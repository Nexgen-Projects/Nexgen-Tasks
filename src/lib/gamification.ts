import { prisma } from "@/lib/prisma";
import { computeTaskCompletionStreakUpdate } from "@/lib/streak-utils";
import { creditCoins, grantLevelUpCoins, COINS_PER_TASK } from "@/lib/coins";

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

function getDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function dateKeyToDate(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);

  return new Date(year, month - 1, day);
}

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

export async function applyTaskCompletionReward(
  userId: number,
  taskId?: number,
) {
  const usuario = await prisma.usuario.findUnique({
    where: { id_usuario: userId },
    select: {
      streakCount: true,
      longestStreak: true,
      xpPoints: true,
      level: true,
      lastActiveDay: true,
      xpMultiplierExpiresAt: true,
    },
  });

  if (!usuario) return null;

  const todayKey = getDateKey(new Date());
  const todayDate = dateKeyToDate(todayKey);
  const lastActiveDayKey = usuario.lastActiveDay
    ? getDateKey(usuario.lastActiveDay)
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

  const updatedUsuario = await prisma.usuario.update({
    where: { id_usuario: userId },
    data: {
      streakCount: nextStreakCount,
      longestStreak: nextLongestStreak,
      xpPoints: nextXpPoints,
      level: nextLevel,
      lastActiveDay: todayDate,
    },
    select: {
      streakCount: true,
      longestStreak: true,
      xpPoints: true,
      level: true,
      coins: true,
    },
  });

  let latestCoins = updatedUsuario.coins;

  if (taskId !== undefined) {
    const coinsForTask = hasActiveXpMultiplier
      ? COINS_PER_TASK * 2
      : COINS_PER_TASK;
    latestCoins = await creditCoins(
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
    await grantLevelUpCoins(userId, previousLevel, nextLevel);
    const freshCoins = await prisma.usuario.findUnique({
      where: { id_usuario: userId },
      select: { coins: true },
    });
    if (freshCoins) latestCoins = freshCoins.coins;
  }

  if (isFirstTaskOfDay) {
    await prisma.streakHistory.upsert({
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

  return buildGamificationStats({
    ...updatedUsuario,
    coins: latestCoins,
  });
}
