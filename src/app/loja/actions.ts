"use server";

import { syncAchievements } from "@/lib/achievements";
import { prisma } from "@/lib/prisma";
import { getUsuarioId } from "@/lib/usuario";
import { cookies } from "next/headers";
// role is now stored on Usuario; no server session lookup needed here

const VALID_THEMES = ["default", "emerald", "cyberpunk", "dracula"] as const;

async function syncAfterShopPurchase(id_usuario: number, fallbackXp: number) {
  const unlockedAchievements = await syncAchievements(id_usuario).catch(() => []);
  if (unlockedAchievements.some((a) => a.xpReward > 0)) {
    const fresh = await prisma.usuario.findUnique({
      where: { id_usuario },
      select: { xpPoints: true },
    });
    return {
      xpPoints: fresh?.xpPoints ?? fallbackXp,
      unlockedAchievements,
    };
  }
  return { xpPoints: fallbackXp, unlockedAchievements };
}

export async function purchaseTheme(theme: string) {
  const id_usuario = await getUsuarioId();
  if (!id_usuario) {
    return { success: false, error: "NÃ£o autorizado" };
  }

  if (!VALID_THEMES.includes(theme as (typeof VALID_THEMES)[number])) {
    return { success: false, error: "Tema invÃ¡lido" };
  }

  const usuario = await prisma.usuario.findUnique({
    where: { id_usuario },
    select: {
      xpPoints: true,
      unlockedThemes: true,
      currentTheme: true,
      email: true,
      role: true,
    },
  });

  if (!usuario) {
    return { success: false, error: "UsuÃ¡rio nÃ£o encontrado" };
  }

  const cost =
    theme === "emerald"
      ? 1000
      : theme === "cyberpunk"
        ? 1200
        : theme === "dracula"
          ? 800
          : 0;
  // admin bypass: allow testing without cost
  const adminModeCookie =
    (await cookies()).get("admin_mode_enabled")?.value === "true";
  const isAdmin = usuario.role === "USER_ADMIN" && adminModeCookie;

  if (!isAdmin && cost > 0 && usuario.xpPoints < cost) {
    return { success: false, error: "XP insuficiente" };
  }

  const unlockedThemes = new Set(usuario.unlockedThemes ?? []);
  unlockedThemes.add(theme);

  const shouldTrackPurchase = !isAdmin && cost > 0;
  const updatedUsuario = await prisma.usuario.update({
    where: { id_usuario },
    data: {
      xpPoints: isAdmin ? usuario.xpPoints : usuario.xpPoints - cost,
      unlockedThemes: Array.from(unlockedThemes),
      currentTheme: theme,
      ...(shouldTrackPurchase
        ? {
            totalShopPurchases: { increment: 1 },
            totalXpSpent: { increment: cost },
          }
        : {}),
    },
    select: { xpPoints: true, unlockedThemes: true, currentTheme: true },
  });

  const { xpPoints, unlockedAchievements } = await syncAfterShopPurchase(
    id_usuario,
    updatedUsuario.xpPoints,
  );

  return {
    success: true,
    xpPoints,
    unlockedThemes: updatedUsuario.unlockedThemes,
    currentTheme: updatedUsuario.currentTheme,
    unlockedAchievements,
  };
}

export async function equipTheme(theme: string) {
  const id_usuario = await getUsuarioId();
  if (!id_usuario) {
    return { success: false, error: "NÃ£o autorizado" };
  }

  if (!VALID_THEMES.includes(theme as (typeof VALID_THEMES)[number])) {
    return { success: false, error: "Tema invÃ¡lido" };
  }

  const usuario = await prisma.usuario.findUnique({
    where: { id_usuario },
    select: { unlockedThemes: true },
  });

  if (!usuario) {
    return { success: false, error: "UsuÃ¡rio nÃ£o encontrado" };
  }

  if (!usuario.unlockedThemes?.includes(theme)) {
    return { success: false, error: "Tema nÃ£o desbloqueado" };
  }

  const updatedUsuario = await prisma.usuario.update({
    where: { id_usuario },
    data: { currentTheme: theme },
    select: { currentTheme: true },
  });

  return { success: true, currentTheme: updatedUsuario.currentTheme };
}

export async function purchaseStreakFreeze() {
  const id_usuario = await getUsuarioId();
  if (!id_usuario) {
    return { success: false, error: "NÃ£o autorizado" };
  }

  const usuario = await prisma.usuario.findUnique({
    where: { id_usuario },
    select: { xpPoints: true, streakFrozenUntil: true, role: true },
  });

  if (!usuario) {
    return { success: false, error: "UsuÃ¡rio nÃ£o encontrado" };
  }

  const adminModeCookie =
    (await cookies()).get("admin_mode_enabled")?.value === "true";
  const isAdmin = usuario.role === "USER_ADMIN" && adminModeCookie;

  const cost = 800;
  if (!isAdmin && usuario.xpPoints < cost) {
    return { success: false, error: "XP insuficiente" };
  }

  const now = new Date();
  const baseDate =
    usuario.streakFrozenUntil && usuario.streakFrozenUntil > now
      ? usuario.streakFrozenUntil
      : now;
  const frozenUntil = new Date(baseDate.getTime() + 7 * 24 * 60 * 60 * 1000);

  const shouldTrackPurchase = !isAdmin && cost > 0;
  const updatedUsuario = await prisma.usuario.update({
    where: { id_usuario },
    data: {
      xpPoints: isAdmin ? usuario.xpPoints : usuario.xpPoints - cost,
      streakFrozenUntil: frozenUntil,
      ...(shouldTrackPurchase
        ? {
            totalShopPurchases: { increment: 1 },
            totalXpSpent: { increment: cost },
          }
        : {}),
    },
    select: { xpPoints: true, streakFrozenUntil: true },
  });

  const { xpPoints, unlockedAchievements } = await syncAfterShopPurchase(
    id_usuario,
    updatedUsuario.xpPoints,
  );

  return {
    success: true,
    xpPoints,
    streakFrozenUntil: updatedUsuario.streakFrozenUntil,
    unlockedAchievements,
  };
}

export async function purchaseAdvancedAi() {
  const id_usuario = await getUsuarioId();
  if (!id_usuario) {
    return { success: false, error: "NÃ£o autorizado" };
  }

  const usuario = await prisma.usuario.findUnique({
    where: { id_usuario },
    select: {
      xpPoints: true,
      advancedAiUses: true,
      purchasedAiQueries: true,
      email: true,
      role: true,
    },
  });

  if (!usuario) {
    return { success: false, error: "UsuÃ¡rio nÃ£o encontrado" };
  }

  const adminModeCookie =
    (await cookies()).get("admin_mode_enabled")?.value === "true";
  const isAdmin = usuario.role === "USER_ADMIN" && adminModeCookie;

  const cost = 150;
  if (!isAdmin && usuario.xpPoints < cost) {
    return { success: false, error: "XP insuficiente" };
  }

  const shouldTrackPurchase = !isAdmin && cost > 0;
  const updatedUsuario = await prisma.usuario.update({
    where: { id_usuario },
    data: {
      xpPoints: isAdmin ? usuario.xpPoints : usuario.xpPoints - cost,
      advancedAiUses: (usuario.advancedAiUses ?? 0) + 1,
      purchasedAiQueries: (usuario.purchasedAiQueries ?? 0) + 1,
      ...(shouldTrackPurchase
        ? {
            totalShopPurchases: { increment: 1 },
            totalXpSpent: { increment: cost },
          }
        : {}),
    },
    select: {
      xpPoints: true,
      advancedAiUses: true,
      purchasedAiQueries: true,
    },
  });

  const { xpPoints, unlockedAchievements } = await syncAfterShopPurchase(
    id_usuario,
    updatedUsuario.xpPoints,
  );

  return {
    success: true,
    xpPoints,
    advancedAiUses: updatedUsuario.advancedAiUses,
    purchasedAiQueries: updatedUsuario.purchasedAiQueries,
    unlockedAchievements,
  };
}
