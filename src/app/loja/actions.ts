"use server";

import { syncAchievements } from "@/lib/achievements";
import {
  debitCoinsInTx,
  InsufficientCoinsError,
  isValidUuid,
} from "@/lib/coins";
import { prisma } from "@/lib/prisma";
import { getUsuarioId } from "@/lib/usuario";
import { cookies } from "next/headers";

const VALID_THEMES = ["default", "emerald", "cyberpunk", "dracula"] as const;

async function syncAfterShopPurchase(
  id_usuario: number,
  fallbackCoins: number,
  fallbackXp: number,
) {
  const unlockedAchievements = await syncAchievements(id_usuario).catch(
    () => [],
  );
  if (
    unlockedAchievements.some(
      (a) => a.xpReward > 0 || a.coinReward > 0,
    )
  ) {
    const fresh = await prisma.usuario.findUnique({
      where: { id_usuario },
      select: { coins: true, xpPoints: true },
    });
    return {
      coins: fresh?.coins ?? fallbackCoins,
      xpPoints: fresh?.xpPoints ?? fallbackXp,
      unlockedAchievements,
    };
  }
  return {
    coins: fallbackCoins,
    xpPoints: fallbackXp,
    unlockedAchievements,
  };
}

export async function purchaseTheme(theme: string, purchaseUuid: string) {
  const id_usuario = await getUsuarioId();
  if (!id_usuario) {
    return { success: false, error: "Não autorizado" };
  }

  if (!VALID_THEMES.includes(theme as (typeof VALID_THEMES)[number])) {
    return { success: false, error: "Tema inválido" };
  }

  if (!isValidUuid(purchaseUuid)) {
    return { success: false, error: "Identificador de compra inválido" };
  }

  const cost =
    theme === "emerald"
      ? 1000
      : theme === "cyberpunk"
        ? 1200
        : theme === "dracula"
          ? 800
          : 0;

  const adminModeCookie =
    (await cookies()).get("admin_mode_enabled")?.value === "true";
  const idempotencyKey = `purchase:${id_usuario}:theme-${theme}:${purchaseUuid}`;

  try {
    const txResult = await prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        Array<{
          coins: number;
          xp_points: number;
          unlocked_themes: string[] | null;
          current_theme: string | null;
          role: string;
        }>
      >`
        SELECT "coins", "xp_points", "unlocked_themes", "current_theme", "role"
        FROM "usuario"
        WHERE "id_usuario" = ${id_usuario}
        FOR UPDATE
      `;

      const usuario = rows[0];
      if (!usuario) return null;

      const isAdmin = usuario.role === "USER_ADMIN" && adminModeCookie;
      const unlockedThemes = new Set(usuario.unlocked_themes ?? []);

      if (unlockedThemes.has(theme)) {
        const updated = await tx.usuario.update({
          where: { id_usuario },
          data: { currentTheme: theme },
          select: { unlockedThemes: true, currentTheme: true },
        });
        return {
          alreadyOwned: true,
          coins: usuario.coins,
          xpPoints: usuario.xp_points,
          unlockedThemes: updated.unlockedThemes,
          currentTheme: updated.currentTheme,
        };
      }

      let finalCoins = usuario.coins;
      const shouldTrackPurchase = !isAdmin && cost > 0;
      if (shouldTrackPurchase) {
        finalCoins = await debitCoinsInTx(
          tx,
          id_usuario,
          cost,
          idempotencyKey,
          {
            referenceType: "shop_theme",
            referenceId: theme,
            description: `Compra: Tema ${theme}`,
          },
        );
      }

      unlockedThemes.add(theme);
      const updated = await tx.usuario.update({
        where: { id_usuario },
        data: {
          unlockedThemes: Array.from(unlockedThemes),
          currentTheme: theme,
          ...(shouldTrackPurchase
            ? { totalShopPurchases: { increment: 1 } }
            : {}),
        },
        select: {
          xpPoints: true,
          unlockedThemes: true,
          currentTheme: true,
        },
      });

      return {
        alreadyOwned: false,
        coins: finalCoins,
        xpPoints: updated.xpPoints,
        unlockedThemes: updated.unlockedThemes,
        currentTheme: updated.currentTheme,
      };
    });

    if (!txResult) {
      return { success: false, error: "Usuário não encontrado" };
    }

    const { coins, xpPoints, unlockedAchievements } = txResult.alreadyOwned
      ? {
          coins: txResult.coins,
          xpPoints: txResult.xpPoints,
          unlockedAchievements: [],
        }
      : await syncAfterShopPurchase(
          id_usuario,
          txResult.coins,
          txResult.xpPoints,
        );

    return {
      success: true,
      alreadyOwned: txResult.alreadyOwned,
      coins,
      xpPoints,
      unlockedThemes: txResult.unlockedThemes,
      currentTheme: txResult.currentTheme,
      unlockedAchievements,
    };
  } catch (error) {
    if (error instanceof InsufficientCoinsError) {
      return { success: false, error: "Moedas insuficientes" };
    }
    throw error;
  }
}

export async function equipTheme(theme: string) {
  const id_usuario = await getUsuarioId();
  if (!id_usuario) {
    return { success: false, error: "Não autorizado" };
  }

  if (!VALID_THEMES.includes(theme as (typeof VALID_THEMES)[number])) {
    return { success: false, error: "Tema inválido" };
  }

  const usuario = await prisma.usuario.findUnique({
    where: { id_usuario },
    select: { unlockedThemes: true },
  });

  if (!usuario) {
    return { success: false, error: "Usuário não encontrado" };
  }

  if (!usuario.unlockedThemes?.includes(theme)) {
    return { success: false, error: "Tema não desbloqueado" };
  }

  const updatedUsuario = await prisma.usuario.update({
    where: { id_usuario },
    data: { currentTheme: theme },
    select: { currentTheme: true },
  });

  return { success: true, currentTheme: updatedUsuario.currentTheme };
}

export async function purchaseStreakFreeze(purchaseUuid: string) {
  const id_usuario = await getUsuarioId();
  if (!id_usuario) {
    return { success: false, error: "Não autorizado" };
  }

  if (!isValidUuid(purchaseUuid)) {
    return { success: false, error: "Identificador de compra inválido" };
  }

  const adminModeCookie =
    (await cookies()).get("admin_mode_enabled")?.value === "true";

  const cost = 800;
  const idempotencyKey = `purchase:${id_usuario}:streak-freeze:${purchaseUuid}`;

  try {
    const txResult = await prisma.$transaction(async (tx) => {
      const usuario = await tx.usuario.findUnique({
        where: { id_usuario },
        select: {
          coins: true,
          xpPoints: true,
          streakFrozenUntil: true,
          role: true,
        },
      });

      if (!usuario) return null;

      const isAdmin = usuario.role === "USER_ADMIN" && adminModeCookie;

      if (!isAdmin) {
        const existingTx = await tx.coinTransaction.findUnique({
          where: { idempotencyKey },
          select: { id: true },
        });
        if (existingTx) {
          return {
            coins: usuario.coins,
            xpPoints: usuario.xpPoints,
            streakFrozenUntil: usuario.streakFrozenUntil,
          };
        }

        const finalCoins = await debitCoinsInTx(
          tx,
          id_usuario,
          cost,
          idempotencyKey,
          {
            referenceType: "shop_item",
            referenceId: "streak-freeze",
            description: "Compra: Congelador de Streak (7 dias)",
          },
        );

        const now = new Date();
        const baseDate =
          usuario.streakFrozenUntil && usuario.streakFrozenUntil > now
            ? usuario.streakFrozenUntil
            : now;
        const frozenUntil = new Date(
          baseDate.getTime() + 7 * 24 * 60 * 60 * 1000,
        );

        const updated = await tx.usuario.update({
          where: { id_usuario },
          data: {
            streakFrozenUntil: frozenUntil,
            totalShopPurchases: { increment: 1 },
          },
          select: { xpPoints: true, streakFrozenUntil: true },
        });

        return {
          coins: finalCoins,
          xpPoints: updated.xpPoints,
          streakFrozenUntil: updated.streakFrozenUntil,
        };
      }

      const now = new Date();
      const baseDate =
        usuario.streakFrozenUntil && usuario.streakFrozenUntil > now
          ? usuario.streakFrozenUntil
          : now;
      const frozenUntil = new Date(
        baseDate.getTime() + 7 * 24 * 60 * 60 * 1000,
      );

      const updated = await tx.usuario.update({
        where: { id_usuario },
        data: { streakFrozenUntil: frozenUntil },
        select: { coins: true, xpPoints: true, streakFrozenUntil: true },
      });

      return updated;
    });

    if (!txResult) {
      return { success: false, error: "Usuário não encontrado" };
    }

    const { coins, xpPoints, unlockedAchievements } =
      await syncAfterShopPurchase(
        id_usuario,
        txResult.coins,
        txResult.xpPoints,
      );

    return {
      success: true,
      coins,
      xpPoints,
      streakFrozenUntil: txResult.streakFrozenUntil,
      unlockedAchievements,
    };
  } catch (error) {
    if (error instanceof InsufficientCoinsError) {
      return { success: false, error: "Moedas insuficientes" };
    }
    throw error;
  }
}

export async function purchaseAdvancedAi(purchaseUuid: string) {
  const id_usuario = await getUsuarioId();
  if (!id_usuario) {
    return { success: false, error: "Não autorizado" };
  }

  if (!isValidUuid(purchaseUuid)) {
    return { success: false, error: "Identificador de compra inválido" };
  }

  const adminModeCookie =
    (await cookies()).get("admin_mode_enabled")?.value === "true";

  const cost = 150;
  const idempotencyKey = `purchase:${id_usuario}:advanced-ai:${purchaseUuid}`;

  try {
    const txResult = await prisma.$transaction(async (tx) => {
      const usuario = await tx.usuario.findUnique({
        where: { id_usuario },
        select: {
          coins: true,
          xpPoints: true,
          advancedAiUses: true,
          purchasedAiQueries: true,
          role: true,
        },
      });

      if (!usuario) return null;

      const isAdmin = usuario.role === "USER_ADMIN" && adminModeCookie;

      if (!isAdmin) {
        const existingTx = await tx.coinTransaction.findUnique({
          where: { idempotencyKey },
          select: { id: true },
        });
        if (existingTx) {
          return {
            coins: usuario.coins,
            xpPoints: usuario.xpPoints,
            advancedAiUses: usuario.advancedAiUses,
            purchasedAiQueries: usuario.purchasedAiQueries,
          };
        }

        const finalCoins = await debitCoinsInTx(
          tx,
          id_usuario,
          cost,
          idempotencyKey,
          {
            referenceType: "shop_item",
            referenceId: "advanced-ai",
            description: "Compra: Consulta Extra de IA",
          },
        );

        const updated = await tx.usuario.update({
          where: { id_usuario },
          data: {
            advancedAiUses: { increment: 1 },
            purchasedAiQueries: { increment: 1 },
            totalShopPurchases: { increment: 1 },
          },
          select: {
            xpPoints: true,
            advancedAiUses: true,
            purchasedAiQueries: true,
          },
        });

        return {
          coins: finalCoins,
          xpPoints: updated.xpPoints,
          advancedAiUses: updated.advancedAiUses,
          purchasedAiQueries: updated.purchasedAiQueries,
        };
      }

      const updated = await tx.usuario.update({
        where: { id_usuario },
        data: {
          advancedAiUses: { increment: 1 },
          purchasedAiQueries: { increment: 1 },
        },
        select: {
          coins: true,
          xpPoints: true,
          advancedAiUses: true,
          purchasedAiQueries: true,
        },
      });

      return updated;
    });

    if (!txResult) {
      return { success: false, error: "Usuário não encontrado" };
    }

    const { coins, xpPoints, unlockedAchievements } =
      await syncAfterShopPurchase(
        id_usuario,
        txResult.coins,
        txResult.xpPoints,
      );

    return {
      success: true,
      coins,
      xpPoints,
      advancedAiUses: txResult.advancedAiUses,
      purchasedAiQueries: txResult.purchasedAiQueries,
      unlockedAchievements,
    };
  } catch (error) {
    if (error instanceof InsufficientCoinsError) {
      return { success: false, error: "Moedas insuficientes" };
    }
    throw error;
  }
}
