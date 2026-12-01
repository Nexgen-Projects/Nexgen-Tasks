import { prisma } from "@/lib/prisma";
import { INTERACTIVE_TRANSACTION_OPTIONS } from "@/lib/prisma-transaction";
import {
  computeTaskCompletionStreakUpdate,
  dateKeyToUtcDate,
  dateOnlyKey,
  getDateKeyInTimezone,
} from "@/lib/streak-utils";
import { getNewlyUnlockedThemes, type ThemeCatalogEntry } from "@/lib/themes";
import {
  COINS_PER_TASK,
  creditCoinsInTx,
  grantLevelUpCoinsInTx,
  type PrismaTxClient,
} from "@/lib/coins";

export const XP_PER_TASK_COMPLETION = 10;
export const XP_PER_LEVEL = 100;

export type GamificationStats = {
  streakCount: number;
  longestStreak: number;
  xpPoints: number;
  level: number;
  coins?: number;
  xpInCurrentLevel: number;
  xpForNextLevel: number;
  progressPercent: number;
};

export type TaskCompletionRewardResult = {
  stats: GamificationStats;
  xpEarned: number;
  coinsEarned: number;
  newlyUnlockedThemes: ThemeCatalogEntry[];
};

export function buildGamificationStats(input: {
  streakCount: number;
  longestStreak: number;
  xpPoints: number;
  level: number;
  coins?: number;
}): GamificationStats {
  const xpInCurrentLevel = input.xpPoints % XP_PER_LEVEL;

  return {
    streakCount: input.streakCount,
    longestStreak: input.longestStreak,
    xpPoints: input.xpPoints,
    level: input.level,
    ...(input.coins !== undefined ? { coins: input.coins } : {}),
    xpInCurrentLevel,
    xpForNextLevel: XP_PER_LEVEL,
    progressPercent: Math.min(
      100,
      Math.round((xpInCurrentLevel / XP_PER_LEVEL) * 100),
    ),
  };
}

export async function applyTaskCompletionRewardInTx(
  tx: PrismaTxClient,
  userId: number,
  taskId?: number,
): Promise<TaskCompletionRewardResult | null> {
  // Lock + leitura na mesma consulta: evita race conditions em XP/nível/streak
  // concorrentes sem pagar dois round trips até o banco.
  const lockedRows = await tx.$queryRaw<
    Array<{
      streak_count: number;
      longest_streak: number;
      xp_points: number;
      level: number;
      coins: number;
      last_active_day: Date | null;
      xp_multiplier_expires_at: Date | null;
      unlocked_themes: string[];
      timezone: string;
    }>
  >`
    SELECT
      "streak_count",
      "longest_streak",
      "xp_points",
      "level",
      "coins",
      "last_active_day",
      "xp_multiplier_expires_at",
      "unlocked_themes",
      "timezone"
    FROM "usuario"
    WHERE "id_usuario" = ${userId}
    FOR UPDATE
  `;

  const locked = lockedRows[0];
  if (!locked) return null;

  const usuario = {
    streakCount: locked.streak_count,
    longestStreak: locked.longest_streak,
    xpPoints: locked.xp_points,
    level: locked.level,
    coins: locked.coins,
    lastActiveDay: locked.last_active_day,
    xpMultiplierExpiresAt: locked.xp_multiplier_expires_at,
    unlockedThemes: locked.unlocked_themes,
    timezone: locked.timezone,
  };

  // "Hoje" no fuso do usuário: sem isso, quem conclui tarefa à noite (BRT)
  // gravaria o dia seguinte em UTC e a oferta de restauração ficaria atrasada.
  const todayKey = getDateKeyInTimezone(new Date(), usuario.timezone);
  const todayDate = dateKeyToUtcDate(todayKey);
  const lastActiveDayKey = usuario.lastActiveDay
    ? dateOnlyKey(usuario.lastActiveDay)
    : null;

  const { isFirstTaskOfDay, nextStreakCount, nextLongestStreak } =
    computeTaskCompletionStreakUpdate({
      streakCount: usuario.streakCount,
      longestStreak: usuario.longestStreak,
      lastActiveDayKey,
      todayKey,
    });

  const now = new Date();
  const hasActiveXpMultiplier =
    usuario.xpMultiplierExpiresAt instanceof Date &&
    usuario.xpMultiplierExpiresAt > now;
  const rewardXp = hasActiveXpMultiplier
    ? XP_PER_TASK_COMPLETION * 2
    : XP_PER_TASK_COMPLETION;

  const previousLevel = usuario.level;
  const nextXpPoints = usuario.xpPoints + rewardXp;
  const nextLevel = Math.floor(nextXpPoints / XP_PER_LEVEL) + 1;

  const updatedUsuario = await tx.usuario.update({
    where: { id_usuario: userId },
    data: {
      streakCount: nextStreakCount,
      longestStreak: nextLongestStreak,
      xpPoints: nextXpPoints,
      level: nextLevel,
      lastActiveDay: todayDate,
      // A ofensiva recomeçou: o rompimento anterior deixa de ser restaurável.
      ...(isFirstTaskOfDay
        ? { previousStreak: null, streakBrokenAt: null }
        : {}),
    },
    select: {
      streakCount: true,
      longestStreak: true,
      xpPoints: true,
      level: true,
      coins: true,
    },
  });

  const initialCoins = usuario.coins;
  let latestCoins = updatedUsuario.coins;

  if (taskId !== undefined) {
    const coinsForTask = hasActiveXpMultiplier
      ? COINS_PER_TASK * 2
      : COINS_PER_TASK;
    latestCoins = await creditCoinsInTx(
      tx,
      userId,
      coinsForTask,
      "task",
      `task:${taskId}:first-complete`,
      {
        referenceType: "tarefa",
        referenceId: String(taskId),
        description: "Tarefa concluída",
      },
    );
  }

  if (nextLevel > previousLevel) {
    const afterLevelCoins = await grantLevelUpCoinsInTx(
      tx,
      userId,
      previousLevel,
      nextLevel,
    );
    if (afterLevelCoins !== null) {
      latestCoins = afterLevelCoins;
    }
  }

  if (isFirstTaskOfDay) {
    await tx.streakHistory.upsert({
      where: {
        userId_activityDate: {
          userId,
          activityDate: todayDate,
        },
      },
      update: {
        xpEarned: {
          increment: rewardXp,
        },
      },
      create: {
        userId,
        activityDate: todayDate,
        xpEarned: rewardXp,
      },
    });
  }

  return {
    stats: buildGamificationStats({
      ...updatedUsuario,
      coins: latestCoins,
    }),
    xpEarned: rewardXp,
    coinsEarned: Math.max(0, latestCoins - initialCoins),
    newlyUnlockedThemes: getNewlyUnlockedThemes(
      previousLevel,
      nextLevel,
      usuario.unlockedThemes,
    ),
  };
}

export async function applyTaskCompletionReward(
  userId: number,
  taskId?: number,
) {
  const result = await prisma.$transaction(
    (tx) => applyTaskCompletionRewardInTx(tx, userId, taskId),
    INTERACTIVE_TRANSACTION_OPTIONS,
  );
  return result?.stats ?? null;
}
