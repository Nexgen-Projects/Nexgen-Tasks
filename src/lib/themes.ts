export type ThemeId =
  | "default"
  | "dracula"
  | "emerald"
  | "aurora"
  | "cyberpunk"
  | "nebula"
  | "gold"
  | "paper"
  | "forest"
  | "ruby"
  | "ocean"
  | "eclipse";

export type ThemeCatalogEntry = {
  id: ThemeId;
  name: string;
  requiredLevel: number;
  /** Preço em moedas. Presente apenas em temas exclusivos de compra. */
  priceCoins?: number;
  /** Tema que só é liberado por compra, nunca por nível. */
  purchaseOnly?: boolean;
  secret?: boolean;
};

export type ThemeAccess = {
  level: number;
  unlockedThemes: readonly string[];
};

export const THEME_CATALOG: readonly ThemeCatalogEntry[] = [
  { id: "default", name: "Padrão", requiredLevel: 1 },
  { id: "dracula", name: "Drácula", requiredLevel: 3 },
  { id: "emerald", name: "Esmeralda", requiredLevel: 5 },
  { id: "aurora", name: "Aurora Boreal", requiredLevel: 6 },
  { id: "cyberpunk", name: "Cyberpunk", requiredLevel: 8 },
  { id: "nebula", name: "Nebulosa", requiredLevel: 10 },
  { id: "gold", name: "Dourado", requiredLevel: 12 },
  {
    id: "paper",
    name: "Papel",
    requiredLevel: 1,
    priceCoins: 400,
    purchaseOnly: true,
  },
  {
    id: "forest",
    name: "Floresta",
    requiredLevel: 1,
    priceCoins: 600,
    purchaseOnly: true,
  },
  {
    id: "ruby",
    name: "Rubi",
    requiredLevel: 1,
    priceCoins: 900,
    purchaseOnly: true,
  },
  {
    id: "ocean",
    name: "Oceano Profundo",
    requiredLevel: 1,
    priceCoins: 1200,
    purchaseOnly: true,
  },
  { id: "eclipse", name: "Eclipse Solar", requiredLevel: 15, secret: true },
];

const THEME_BY_ID = new Map<string, ThemeCatalogEntry>(
  THEME_CATALOG.map((theme) => [theme.id, theme]),
);

export function findTheme(themeId: string): ThemeCatalogEntry | null {
  return THEME_BY_ID.get(themeId) ?? null;
}

export function isThemeUnlocked(themeId: string, access: ThemeAccess): boolean {
  const theme = THEME_BY_ID.get(themeId);
  if (!theme) return false;

  if (theme.purchaseOnly) {
    return access.unlockedThemes.includes(theme.id);
  }

  return access.level >= theme.requiredLevel || access.unlockedThemes.includes(theme.id);
}

export function canPreviewTheme(themeId: string, access: ThemeAccess): boolean {
  const theme = THEME_BY_ID.get(themeId);
  if (!theme) return false;

  return !theme.secret || isThemeUnlocked(themeId, access);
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
      !theme.purchaseOnly &&
      theme.requiredLevel > prevLevel &&
      theme.requiredLevel <= newLevel &&
      !alreadyUnlocked.has(theme.id),
  );
}
