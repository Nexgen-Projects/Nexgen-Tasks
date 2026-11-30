import type { AchievementRarity } from "@/lib/achievements-catalog";
import { prisma } from "@/lib/prisma";
import {
  selectFeaturedAchievements,
  type FeaturedAchievement,
} from "@/lib/profile-showcase";

export type ProfileShowcaseData = {
  achievements: FeaturedAchievement[];
  unlockedCount: number;
  totalCount: number;
};

/**
 * Carrega a vitrine de conquistas de qualquer usuário. Mantém a consulta
 * enxuta para poder ser reutilizada no futuro perfil de amigos.
 */
export async function loadProfileShowcase(
  userId: number,
): Promise<ProfileShowcaseData> {
  const [rows, totalCount] = await Promise.all([
    prisma.userAchievement.findMany({
      where: { userId, achievement: { isActive: true } },
      orderBy: { unlockedAt: "desc" },
      select: {
        unlockedAt: true,
        achievement: {
          select: {
            id: true,
            code: true,
            name: true,
            description: true,
            icon: true,
            rarity: true,
          },
        },
      },
    }),
    prisma.achievement.count({ where: { isActive: true } }),
  ]);

  const achievements: FeaturedAchievement[] = rows
    .filter((row) => Boolean(row.achievement))
    .map((row) => ({
      id: row.achievement.id,
      code: row.achievement.code,
      name: row.achievement.name,
      description: row.achievement.description,
      icon: row.achievement.icon,
      rarity: row.achievement.rarity as AchievementRarity,
      unlockedAt: row.unlockedAt.toISOString(),
    }));

  return {
    achievements: selectFeaturedAchievements(achievements),
    unlockedCount: achievements.length,
    totalCount,
  };
}
