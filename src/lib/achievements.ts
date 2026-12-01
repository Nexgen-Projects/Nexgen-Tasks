import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import {
  creditCoinsInTx,
  grantLevelUpCoinsInTx,
  type PrismaTxClient,
} from "@/lib/coins";
import { prisma } from "@/lib/prisma";
import { INTERACTIVE_TRANSACTION_OPTIONS } from "@/lib/prisma-transaction";
import type {
  AchievementCategory,
  AchievementIcon,
  AchievementRarity,
  UnlockedAchievement,
} from "@/lib/achievements-catalog";
import {
  ACHIEVEMENT_XP_PER_LEVEL,
  computeMetricsFromRawData,
  evaluateAchievementCode,
  runAchievementSync,
  type AchievementInsertInput,
  type AchievementSyncStore,
  type AchievementSyncResult,
  type UserAchievementMetrics,
} from "@/lib/achievements-engine";

export type AchievementCatalogWithStatus = {
  id: string;
  code: string;
  name: string;
  description: string;
  category: AchievementCategory;
  icon: AchievementIcon | string;
  color: string | null;
  rarity: AchievementRarity;
  target: number;
  progress: number;
  xpReward: number;
  coinReward: number;
  isSecret: boolean;
  sortOrder: number;
  isUnlocked: boolean;
  unlockedAt: string | null;
  seenAt: string | null;
  isNew: boolean;
};

type PrismaQueryable = Pick<
  PrismaClient,
  | "usuario"
  | "tarefa"
  | "backlogGoal"
  | "weeklyTaskTodoSync"
  | "streakHistory"
  | "achievement"
  | "userAchievement"
  | "$queryRaw"
  | "$executeRaw"
>;

export async function loadUserAchievementMetrics(
  client: PrismaQueryable,
  userId: number,
): Promise<UserAchievementMetrics | null> {
  const usuario = await client.usuario.findUnique({
    where: { id_usuario: userId },
    select: {
      streakCount: true,
      level: true,
      xpPoints: true,
      timezone: true,
      totalTasksCompleted: true,
      totalAiQueries: true,
      totalShopPurchases: true,
      totalCoinsSpent: true,
      totalXpSpent: true,
      peakOverdueTasks: true,
      achievementsXpEnabled: true,
      unlockedThemes: true,
    },
  });

  if (!usuario) return null;

  const [
    completedTasksTotal,
    urgentCompletedCount,
    completedTasksWithDate,
    tasksWithDeadline,
    pendingWithDeadline,
    backlogCompletedCount,
    completedWeeklySyncs,
    streakHistoryRows,
  ] = await Promise.all([
    client.tarefa.count({
      where: { id_usuario: userId, estado_tarefa: "Finalizada" },
    }),
    client.tarefa.count({
      where: {
        id_usuario: userId,
        estado_tarefa: "Finalizada",
        prioridade: "Urgente",
      },
    }),
    client.tarefa.findMany({
      where: {
        id_usuario: userId,
        estado_tarefa: "Finalizada",
        data_conclusao: { not: null },
      },
      select: { data_conclusao: true, data_prazo: true },
    }),
    client.tarefa.findMany({
      where: {
        id_usuario: userId,
        createdAt: { not: null },
        data_prazo: { not: null },
      },
      select: { createdAt: true, data_prazo: true },
    }),
    client.tarefa.findMany({
      where: {
        id_usuario: userId,
        estado_tarefa: { not: "Finalizada" },
        data_prazo: { not: null },
      },
      select: { data_prazo: true },
    }),
    client.backlogGoal.count({
      where: { userId, status: "COMPLETED" },
    }),
    client.weeklyTaskTodoSync.findMany({
      where: {
        weeklyTask: { userId },
        tarefa: { estado_tarefa: "Finalizada" },
      },
      select: { scheduledDate: true },
    }),
    client.streakHistory.findMany({
      where: { userId },
      select: { activityDate: true, protected: true, xpEarned: true },
      orderBy: { activityDate: "asc" },
    }),
  ]);

  return computeMetricsFromRawData({
    userId,
    level: usuario.level,
    xpPoints: usuario.xpPoints,
    streakCount: usuario.streakCount,
    timezone: usuario.timezone,
    totalTasksCompleted: usuario.totalTasksCompleted,
    totalAiQueries: usuario.totalAiQueries,
    totalShopPurchases: usuario.totalShopPurchases,
    totalCoinsSpent: usuario.totalCoinsSpent,
    totalXpSpent: usuario.totalXpSpent,
    peakOverdueTasks: usuario.peakOverdueTasks,
    achievementsXpEnabled: usuario.achievementsXpEnabled,
    unlockedThemes: usuario.unlockedThemes,
    completedTasksTotal,
    urgentCompletedCount,
    completedTasksWithDate,
    tasksWithDeadline,
    pendingWithDeadline,
    backlogCompletedCount,
    completedWeeklySyncs,
    streakHistoryRows,
  });
}

async function insertAchievementsOnConflictDoNothing(
  client: PrismaQueryable,
  userId: number,
  items: AchievementInsertInput[],
  unlockedAt: Date,
): Promise<string[]> {
  if (items.length === 0) return [];

  const rows = items.map(
    (item) =>
      Prisma.sql`(gen_random_uuid(), ${userId}::integer, ${item.achievementId}::uuid, ${unlockedAt}::timestamp, ${item.progressSnapshot}::integer)`,
  );

  const inserted = await client.$queryRaw<Array<{ achievement_id: string }>>(
    Prisma.sql`
      INSERT INTO "user_achievement" (
        "id",
        "id_usuario",
        "achievement_id",
        "unlocked_at",
        "progress_snapshot"
      )
      VALUES ${Prisma.join(rows)}
      ON CONFLICT ("id_usuario", "achievement_id") DO NOTHING
      RETURNING "achievement_id"::text AS "achievement_id"
    `,
  );

  return inserted.map((r) => r.achievement_id);
}

export function createPrismaTxAchievementSyncStore(
  tx: PrismaTxClient,
): AchievementSyncStore {
  return {
    withUserLock: async (userId, fn) => {
      // Lock transacional por usuário evita race conditions em incrementos concorrentes de XP/nível
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${userId}::bigint)`;

      return fn({
        loadMetrics: (uid) => loadUserAchievementMetrics(tx, uid),
        getActiveCatalog: () =>
          tx.achievement.findMany({
            where: { isActive: true },
            orderBy: { sortOrder: "asc" },
          }),
        getUnlockedAchievementIds: async (uid) => {
          // Filtra achievement_id IS NOT NULL para tolerar janela entre migration e seed
          const existing = await tx.$queryRaw<Array<{ achievement_id: string }>>`
            SELECT "achievement_id"::text AS "achievement_id"
            FROM "user_achievement"
            WHERE "id_usuario" = ${uid}
              AND "achievement_id" IS NOT NULL
          `;
          return new Set(existing.map((e) => e.achievement_id));
        },
        updatePeakOverdue: async (uid, peak) => {
          await tx.usuario.update({
            where: { id_usuario: uid },
            data: { peakOverdueTasks: peak },
          });
        },
        insertAchievementsOnConflictDoNothing: (uid, items, unlockedAt) =>
          insertAchievementsOnConflictDoNothing(tx, uid, items, unlockedAt),
        incrementXpAndUpdateLevel: async (uid, xpIncrement) => {
          const updated = await tx.usuario.update({
            where: { id_usuario: uid },
            data: { xpPoints: { increment: xpIncrement } },
            select: { xpPoints: true, level: true },
          });
          const prevLevel = updated.level;
          const nextLevel =
            Math.floor(updated.xpPoints / ACHIEVEMENT_XP_PER_LEVEL) + 1;
          let result = updated;
          if (nextLevel !== updated.level) {
            result = await tx.usuario.update({
              where: { id_usuario: uid },
              data: { level: nextLevel },
              select: { xpPoints: true, level: true },
            });
            if (nextLevel > prevLevel) {
              await grantLevelUpCoinsInTx(tx, uid, prevLevel, nextLevel);
            }
          }
          return result;
        },
        creditAchievementCoins: async (uid, items) => {
          for (const item of items) {
            if (item.coinReward <= 0) continue;
            await creditCoinsInTx(
              tx,
              uid,
              item.coinReward,
              "achievement",
              `achievement:${uid}:${item.achievementId}`,
              {
                referenceType: "achievement",
                referenceId: item.achievementId,
                description: `Conquista: ${item.name}`,
              },
            );
          }
        },
      });
    },
  };
}

export function createPrismaAchievementSyncStore(
  client: PrismaClient,
): AchievementSyncStore {
  return {
    withUserLock: async (userId, fn) =>
      client.$transaction(
        (tx) => createPrismaTxAchievementSyncStore(tx).withUserLock(userId, fn),
        INTERACTIVE_TRANSACTION_OPTIONS,
      ),
  };
}

/**
 * Executa syncAchievements usando uma transação Prisma já aberta,
 * permitindo rollback atômico conjunto com a operação chamadora.
 */
export async function syncAchievementsInTx(
  tx: PrismaTxClient,
  userId: number,
): Promise<AchievementSyncResult> {
  return runAchievementSync(createPrismaTxAchievementSyncStore(tx), userId, {
    grantXp: true,
  });
}

/**
 * Avalia e persiste conquistas para o usuário a partir do catálogo no banco.
 * Usa lock transacional + ON CONFLICT (id_usuario, achievement_id) DO NOTHING RETURNING
 * para garantir idempotência e nunca duplicar XP sob concorrência.
 */
export async function syncAchievements(
  userId: number,
): Promise<AchievementSyncResult> {
  return runAchievementSync(createPrismaAchievementSyncStore(prisma), userId, {
    grantXp: true,
  });
}

export async function getAchievementsCatalogForUser(userId: number): Promise<{
  achievements: AchievementCatalogWithStatus[];
  unlockedCount: number;
  totalCount: number;
  totalXpEarned: number;
  unseenCount: number;
}> {
  const [catalog, userAchievements, metrics] = await Promise.all([
    prisma.achievement.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
    }),
    // Ignora linhas com achievement_id NULL durante a janela entre migration e seed
    prisma.$queryRaw<
      Array<{
        achievement_id: string;
        unlocked_at: Date;
        seen_at: Date | null;
      }>
    >`
      SELECT
        "achievement_id"::text AS "achievement_id",
        "unlocked_at",
        "seen_at"
      FROM "user_achievement"
      WHERE "id_usuario" = ${userId}
        AND "achievement_id" IS NOT NULL
    `,
    loadUserAchievementMetrics(prisma, userId),
  ]);

  const unlockedMap = new Map(
    userAchievements.map((ua) => [
      ua.achievement_id,
      { unlockedAt: ua.unlocked_at, seenAt: ua.seen_at },
    ]),
  );

  let unlockedCount = 0;
  let totalXpEarned = 0;
  let unseenCount = 0;

  const achievements: AchievementCatalogWithStatus[] = catalog.map((a) => {
    const ua = unlockedMap.get(a.id);
    const isUnlocked = Boolean(ua);
    const isHidden = a.isSecret && !isUnlocked;
    const isNew = isUnlocked && !ua?.seenAt;

    if (isUnlocked) {
      unlockedCount += 1;
      totalXpEarned += a.xpReward;
    }
    if (isNew) {
      unseenCount += 1;
    }

    const rawProgress = isUnlocked
      ? a.target
      : isHidden || !metrics
        ? 0
        : Math.min(a.target, evaluateAchievementCode(a.code, metrics).progress);

    return {
      id: a.id,
      code: a.code,
      name: isHidden ? "???" : a.name,
      description: isHidden
        ? "Conquista secreta — desbloqueie para revelar."
        : a.description,
      category: a.category as AchievementCategory,
      icon: isHidden ? "Lock" : a.icon,
      color: a.color,
      rarity: a.rarity as AchievementRarity,
      target: a.target,
      progress: rawProgress,
      xpReward: a.xpReward,
      coinReward: a.coinReward,
      isSecret: a.isSecret,
      sortOrder: a.sortOrder,
      isUnlocked,
      unlockedAt: ua?.unlockedAt?.toISOString() ?? null,
      seenAt: ua?.seenAt?.toISOString() ?? null,
      isNew,
    };
  });

  return {
    achievements,
    unlockedCount,
    totalCount: catalog.length,
    totalXpEarned,
    unseenCount,
  };
}

export async function getRecentAchievements(
  userId: number,
  limit: number,
): Promise<UnlockedAchievement[]> {
  const rows = await prisma.userAchievement.findMany({
    where: {
      userId,
      achievement: { isActive: true },
    },
    orderBy: { unlockedAt: "desc" },
    take: limit,
    include: {
      achievement: true,
    },
  });

  return rows
    .filter((row) => Boolean(row.achievement))
    .map((row) => ({
      id: row.achievement.id,
      code: row.achievement.code,
      name: row.achievement.name,
      title: row.achievement.name,
      description: row.achievement.description,
      category: row.achievement.category as AchievementCategory,
      icon: row.achievement.icon as AchievementIcon,
      color: row.achievement.color,
      rarity: row.achievement.rarity as AchievementRarity,
      xpReward: row.achievement.xpReward,
      coinReward: row.achievement.coinReward,
      unlockedAt: row.unlockedAt.toISOString(),
    }));
}

export async function getUnlockedAchievementMap(userId: number) {
  const rows = await prisma.userAchievement.findMany({
    where: { userId, achievement: { isActive: true } },
    select: {
      achievementId: true,
      unlockedAt: true,
      achievement: { select: { code: true } },
    },
  });
  return new Map(
    rows
      .filter((r) => Boolean(r.achievement))
      .map((r) => [r.achievement.code, r.unlockedAt]),
  );
}
