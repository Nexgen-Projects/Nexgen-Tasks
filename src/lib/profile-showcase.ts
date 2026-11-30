import type { AchievementRarity } from "./achievements-catalog";
import {
  findTheme,
  THEME_CATALOG,
  type ThemeCatalogEntry,
} from "./themes.ts";

export const FEATURED_ACHIEVEMENTS_LIMIT = 6;
export const DEFAULT_PROFILE_TIME_ZONE = "America/Sao_Paulo";

export type FeaturedAchievement = {
  id: string;
  code: string;
  name: string;
  description: string;
  icon: string;
  rarity: AchievementRarity;
  unlockedAt: string | null;
};

export type ProfileShowcaseStats = {
  level: number;
  xpInCurrentLevel: number;
  xpForNextLevel: number;
  progressPercent: number;
  streakCount: number;
  longestStreak: number;
  totalTasksCompleted: number;
  unlockedCount: number;
  totalAchievements: number;
  coins: number;
};

const RARITY_RANK: Record<AchievementRarity, number> = {
  comum: 0,
  rara: 1,
  epica: 2,
  lendaria: 3,
};

/**
 * Seleciona as conquistas da vitrine: primeiro as mais raras, depois as mais
 * recentes. A lista é limitada para manter o perfil leve no mobile.
 */
export function selectFeaturedAchievements<
  T extends Pick<FeaturedAchievement, "rarity" | "unlockedAt">,
>(achievements: readonly T[], limit = FEATURED_ACHIEVEMENTS_LIMIT): T[] {
  const safeLimit = Math.max(0, Math.floor(limit));

  return [...achievements]
    .sort((a, b) => {
      const rarityDiff = RARITY_RANK[b.rarity] - RARITY_RANK[a.rarity];
      if (rarityDiff !== 0) return rarityDiff;

      return (b.unlockedAt ?? "").localeCompare(a.unlockedAt ?? "");
    })
    .slice(0, safeLimit);
}

export function resolveProfileTheme(
  themeId: string | null | undefined,
): ThemeCatalogEntry {
  const theme = themeId ? findTheme(themeId) : null;
  return theme ?? THEME_CATALOG[0];
}

export function resolveProfileTimeZone(
  candidate: string | null | undefined,
): string {
  if (!candidate) return DEFAULT_PROFILE_TIME_ZONE;

  try {
    new Intl.DateTimeFormat("en-US", { timeZone: candidate });
    return candidate;
  } catch {
    return DEFAULT_PROFILE_TIME_ZONE;
  }
}

export function formatProfileDate(
  iso: string | null | undefined,
  timeZone: string,
): string | null {
  if (!iso) return null;

  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;

  try {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: resolveProfileTimeZone(timeZone),
    }).format(date);
  } catch {
    return null;
  }
}
