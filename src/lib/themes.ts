export type ThemeId = "default" | "dracula" | "emerald" | "cyberpunk" | "gold";

export type ThemeCatalogEntry = {
  id: ThemeId;
  name: string;
  requiredLevel: number;
};

export type ThemeAccess = {
  level: number;
  unlockedThemes: readonly string[];
};

export const THEME_CATALOG: readonly ThemeCatalogEntry[] = [
  { id: "default", name: "Padrão", requiredLevel: 1 },
  { id: "dracula", name: "Drácula", requiredLevel: 3 },
  { id: "emerald", name: "Esmeralda", requiredLevel: 5 },
  { id: "cyberpunk", name: "Cyberpunk", requiredLevel: 8 },
  { id: "gold", name: "Dourado", requiredLevel: 12 },
];

const THEME_BY_ID = new Map<string, ThemeCatalogEntry>(
  THEME_CATALOG.map((theme) => [theme.id, theme]),
);

export function isThemeUnlocked(themeId: string, access: ThemeAccess): boolean {
  const theme = THEME_BY_ID.get(themeId);
  if (!theme) return false;

  return access.level >= theme.requiredLevel || access.unlockedThemes.includes(theme.id);
}

export function getNewlyUnlockedThemes(
  prevLevel: number,
  newLevel: number,
  unlockedThemes: readonly string[],
): ThemeCatalogEntry[] {
  if (newLevel <= prevLevel) return [];

  const alreadyUnlocked = new Set(unlockedThemes);
  return THEME_CATALOG.filter(
    (theme) =>
      theme.requiredLevel > prevLevel &&
      theme.requiredLevel <= newLevel &&
      !alreadyUnlocked.has(theme.id),
  );
}
