import { prisma } from "@/lib/prisma";
import type {
  AchievementCategory,
  AchievementIcon,
  AchievementRarity,
  UnlockedAchievement,
} from "@/lib/achievements-catalog";
import {
  evaluateAchievementCode,
  loadUserAchievementMetrics,
  syncAchievementsWithClient,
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
  isSecret: boolean;
  sortOrder: number;
  isUnlocked: boolean;
  unlockedAt: string | null;
  seenAt: string | null;
  isNew: boolean;
};

/**
 * Avalia e persiste conquistas para o usuário a partir do catálogo no banco.
 * Concede XP para conquistas novas com xpReward > 0 e recalcula o nível.
 */
export async function syncAchievements(
  userId: number,
): Promise<UnlockedAchievement[]> {
  return syncAchievementsWithClient(prisma, userId, { grantXp: true });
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
    prisma.userAchievement.findMany({
      where: { userId },
      select: { achievementId: true, unlockedAt: true, seenAt: true },
    }),
    loadUserAchievementMetrics(prisma, userId),
  ]);

  const unlockedMap = new Map(
    userAchievements.map((ua) => [ua.achievementId, ua]),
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

  return rows.map((row) => ({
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
    unlockedAt: row.unlockedAt.toISOString(),
  }));
}

export async function getUnlockedAchievementMap(userId: number) {
  const rows = await prisma.userAchievement.findMany({
    where: { userId },
    select: {
      achievementId: true,
      unlockedAt: true,
      achievement: { select: { code: true } },
    },
  });
  return new Map(rows.map((r) => [r.achievement.code, r.unlockedAt]));
}
