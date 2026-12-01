"use client";

import {
  isCosmeticTheme,
  normalizeBaseThemeMode,
  type BaseThemeMode,
} from "@/lib/themes";

export const BASE_MODE_STORAGE_KEY = "nexgen-base-mode";
export const THEME_STORAGE_KEY = "theme";

export function getStoredBaseMode(): BaseThemeMode {
  if (typeof window === "undefined") {
    return "light";
  }

  try {
    const savedBase = window.localStorage.getItem(BASE_MODE_STORAGE_KEY);
    if (savedBase === "light" || savedBase === "dark") {
      return savedBase;
    }

    const legacyTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (legacyTheme === "dark") {
      window.localStorage.setItem(BASE_MODE_STORAGE_KEY, "dark");
      return "dark";
    }
  } catch {
    // ignore storage access errors
  }

  return "light";
}

export function saveBaseMode(mode: BaseThemeMode): void {
  if (typeof window === "undefined") return;
  const normalized = normalizeBaseThemeMode(mode);
  try {
    window.localStorage.setItem(BASE_MODE_STORAGE_KEY, normalized);
  } catch {
    // ignore storage access errors
  }
}

export function applyDomTheme(themeValue: string): void {
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("data-theme", themeValue);
  }
}

/**
 * Remove qualquer tema cosmético residual do localStorage ("theme") e redefine
 * o atributo data-theme para o modo base ("light" ou "dark") preferido.
 */
export function resetCosmeticThemeToBaseMode(
  setTheme?: (theme: string) => void,
): BaseThemeMode {
  const baseMode = getStoredBaseMode();

  if (typeof window !== "undefined") {
    try {
      const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (isCosmeticTheme(storedTheme) || storedTheme !== baseMode) {
        window.localStorage.setItem(THEME_STORAGE_KEY, baseMode);
      }
    } catch {
      // ignore storage access errors
    }
  }

  applyDomTheme(baseMode);
  setTheme?.(baseMode);
  return baseMode;
}
