import { prisma } from "@/lib/prisma";
import {
  ACHIEVEMENTS,
  getAchievement,
  type AchievementMetrics,
  type UnlockedAchievement,
} from "@/lib/achievements-catalog";

async function loadAchievementMetrics(
  userId: number,
): Promise<AchievementMetrics | null> {
  const [usuario, completedTasks, activeDays] = await Promise.all([
    prisma.usuario.findUnique({
      where: { id_usuario: userId },
      select: { longestStreak: true, level: true },
    }),
    prisma.tarefa.count({
      where: { id_usuario: userId, estado_tarefa: "Finalizada" },
    }),
    prisma.streakHistory.count({ where: { userId } }),
  ]);

  if (!usuario) return null;

  return {
    completedTasks,
    longestStreak: usuario.longestStreak,
    level: usuario.level,
    activeDays,
  };
}

/**
 * Avalia o catálogo e grava as conquistas ainda não desbloqueadas.
 * Idempotente (unique userId+code). Retorna apenas as recém-desbloqueadas.
 * Também funciona como backfill para usuários que já tinham progresso.
 */
export async function syncAchievements(
  userId: number,
): Promise<UnlockedAchievement[]> {
  const [metrics, existing] = await Promise.all([
    loadAchievementMetrics(userId),
    prisma.userAchievement.findMany({
      where: { userId },
      select: { code: true },
    }),
  ]);

  if (!metrics) return [];

  const alreadyUnlocked = new Set(existing.map((a) => a.code));
  const newlyUnlocked = ACHIEVEMENTS.filter(
    (a) => !alreadyUnlocked.has(a.code) && a.isUnlocked(metrics),
  );

  if (newlyUnlocked.length === 0) return [];

  const unlockedAt = new Date();
  await prisma.userAchievement.createMany({
    data: newlyUnlocked.map((a) => ({ userId, code: a.code, unlockedAt })),
    skipDuplicates: true,
  });

  return newlyUnlocked.map((a) => ({
    code: a.code,
    title: a.title,
    description: a.description,
    icon: a.icon,
    unlockedAt: unlockedAt.toISOString(),
  }));
}

export async function getRecentAchievements(
  userId: number,
  limit: number,
): Promise<UnlockedAchievement[]> {
  const rows = await prisma.userAchievement.findMany({
    where: { userId },
    orderBy: { unlockedAt: "desc" },
    // busca a mais para compensar códigos removidos do catálogo
    take: limit + 5,
    select: { code: true, unlockedAt: true },
  });

  return rows
    .flatMap((row) => {
      const def = getAchievement(row.code);
      if (!def) return [];
      return [
        {
          code: def.code,
          title: def.title,
          description: def.description,
          icon: def.icon,
          unlockedAt: row.unlockedAt.toISOString(),
        },
      ];
    })
    .slice(0, limit);
}

export async function getUnlockedAchievementMap(userId: number) {
  const rows = await prisma.userAchievement.findMany({
    where: { userId },
    select: { code: true, unlockedAt: true },
  });
  return new Map(rows.map((r) => [r.code, r.unlockedAt]));
}
