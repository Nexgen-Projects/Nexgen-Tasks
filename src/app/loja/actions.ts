"use server";

import { claimAdminOperationInTx } from "@/lib/admin-operation";
import { syncAchievements } from "@/lib/achievements";
import {
  debitCoinsInTxWithResult,
  InsufficientCoinsError,
  isValidUuid,
} from "@/lib/coins";
import { prisma } from "@/lib/prisma";
import { INTERACTIVE_TRANSACTION_OPTIONS } from "@/lib/prisma-transaction";
import { isThemeUnlocked, THEME_CATALOG, findTheme } from "@/lib/themes";
import { getUsuarioId } from "@/lib/usuario";
import { cookies } from "next/headers";

async function syncAfterShopPurchase(
  id_usuario: number,
  fallbackCoins: number,
  fallbackXp: number,
) {
  const { unlockedAchievements, newlyUnlockedThemes } = await syncAchievements(
    id_usuario,
  ).catch(() => ({
    unlockedAchievements: [],
    newlyUnlockedThemes: [],
  }));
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
      newlyUnlockedThemes,
    };
  }
  return {
    coins: fallbackCoins,
    xpPoints: fallbackXp,
    unlockedAchievements,
    newlyUnlockedThemes,
  };
}

export async function purchaseTheme(themeId: string, purchaseUuid: string) {
  const id_usuario = await getUsuarioId();
  if (!id_usuario) {
    return { success: false as const, error: "Não autorizado" };
  }

  if (!isValidUuid(purchaseUuid)) {
    return {
      success: false as const,
      error: "Identificador de compra inválido",
    };
  }

  const theme = findTheme(themeId);
  if (!theme || !theme.purchaseOnly || !theme.priceCoins) {
    return {
      success: false as const,
      error: "Este tema não está disponível para compra",
    };
  }

  const adminModeCookie =
    (await cookies()).get("admin_mode_enabled")?.value === "true";

  const cost = theme.priceCoins;
  // Chave determinística: um tema cosmético só pode ser comprado uma vez.
  const idempotencyKey = `purchase:${id_usuario}:theme:${theme.id}`;

  try {
    const txResult = await prisma.$transaction(async (tx) => {
      const usuario = await tx.usuario.findUnique({
        where: { id_usuario },
        select: {
          coins: true,
          xpPoints: true,
          role: true,
          unlockedThemes: true,
        },
      });

      if (!usuario) return null;

      // Revalidação dentro da transação: nunca cobra um tema já desbloqueado.
      if (usuario.unlockedThemes.includes(theme.id)) {
        return {
          coins: usuario.coins,
          xpPoints: usuario.xpPoints,
          unlockedThemes: usuario.unlockedThemes,
          alreadyOwned: true,
        };
      }

      const isAdmin = usuario.role === "USER_ADMIN" && adminModeCookie;

      if (isAdmin) {
        const claimed = await claimAdminOperationInTx(
          tx,
          id_usuario,
          purchaseUuid,
          `theme-${theme.id}`,
          `Resgate admin: Tema ${theme.name}`,
        );

        if (!claimed) {
          const fresh = await tx.usuario.findUnique({
            where: { id_usuario },
            select: { coins: true, xpPoints: true, unlockedThemes: true },
          });
          return {
            coins: fresh?.coins ?? usuario.coins,
            xpPoints: fresh?.xpPoints ?? usuario.xpPoints,
            unlockedThemes: fresh?.unlockedThemes ?? usuario.unlockedThemes,
            alreadyOwned: true,
          };
        }

        const updated = await tx.usuario.update({
          where: { id_usuario },
          data: { unlockedThemes: { push: theme.id } },
          select: { coins: true, xpPoints: true, unlockedThemes: true },
        });

        return { ...updated, alreadyOwned: false };
      }

      const debit = await debitCoinsInTxWithResult(
        tx,
        id_usuario,
        cost,
        idempotencyKey,
        {
          referenceType: "shop_item",
          referenceId: `theme-${theme.id}`,
          description: `Compra: Tema ${theme.name}`,
        },
      );

      if (!debit.applied) {
        const fresh = await tx.usuario.findUnique({
          where: { id_usuario },
          select: { coins: true, xpPoints: true, unlockedThemes: true },
        });
        const unlockedThemes =
          fresh?.unlockedThemes ?? usuario.unlockedThemes;

        return {
          coins: fresh?.coins ?? debit.balance,
          xpPoints: fresh?.xpPoints ?? usuario.xpPoints,
          unlockedThemes,
          alreadyOwned: unlockedThemes.includes(theme.id),
        };
      }

      const updated = await tx.usuario.update({
        where: { id_usuario },
        data: {
          unlockedThemes: { push: theme.id },
          totalShopPurchases: { increment: 1 },
        },
        select: { xpPoints: true, unlockedThemes: true },
      });

      return {
        coins: debit.balance,
        xpPoints: updated.xpPoints,
        unlockedThemes: updated.unlockedThemes,
        alreadyOwned: false,
      };
    }, INTERACTIVE_TRANSACTION_OPTIONS);

    if (!txResult) {
      return { success: false as const, error: "Usuário não encontrado" };
    }

    const { coins, xpPoints, unlockedAchievements, newlyUnlockedThemes } =
      await syncAfterShopPurchase(
        id_usuario,
        txResult.coins,
        txResult.xpPoints,
      );

    return {
      success: true as const,
      coins,
      xpPoints,
      unlockedThemes: txResult.unlockedThemes,
      alreadyOwned: txResult.alreadyOwned,
      unlockedAchievements,
      newlyUnlockedThemes,
    };
  } catch (error) {
    if (error instanceof InsufficientCoinsError) {
      return { success: false as const, error: "Moedas insuficientes" };
    }
    throw error;
  }
}

export async function equipTheme(theme: string) {
  const id_usuario = await getUsuarioId();
  if (!id_usuario) {
    return { success: false, error: "Não autorizado" };
  }

  if (!THEME_CATALOG.some((entry) => entry.id === theme)) {
    return { success: false, error: "Tema inválido" };
  }

  const usuario = await prisma.usuario.findUnique({
    where: { id_usuario },
    select: { unlockedThemes: true, level: true },
  });

  if (!usuario) {
    return { success: false, error: "Usuário não encontrado" };
  }

  if (!isThemeUnlocked(theme, usuario)) {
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
        const debit = await debitCoinsInTxWithResult(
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

        if (!debit.applied) {
          const fresh = await tx.usuario.findUnique({
            where: { id_usuario },
            select: {
              coins: true,
              xpPoints: true,
              streakFrozenUntil: true,
            },
          });
          return fresh;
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
          data: {
            streakFrozenUntil: frozenUntil,
            totalShopPurchases: { increment: 1 },
          },
          select: { xpPoints: true, streakFrozenUntil: true },
        });

        return {
          coins: debit.balance,
          xpPoints: updated.xpPoints,
          streakFrozenUntil: updated.streakFrozenUntil,
        };
      }

      const claimed = await claimAdminOperationInTx(
        tx,
        id_usuario,
        purchaseUuid,
        "shop-freeze",
        "Resgate admin: Congelador de Streak",
      );
      if (!claimed) {
        return {
          coins: usuario.coins,
          xpPoints: usuario.xpPoints,
          streakFrozenUntil: usuario.streakFrozenUntil,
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
    }, INTERACTIVE_TRANSACTION_OPTIONS);

    if (!txResult) {
      return { success: false, error: "Usuário não encontrado" };
    }

    const { coins, xpPoints, unlockedAchievements, newlyUnlockedThemes } =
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
      newlyUnlockedThemes,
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
        const debit = await debitCoinsInTxWithResult(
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

        if (!debit.applied) {
          const fresh = await tx.usuario.findUnique({
            where: { id_usuario },
            select: {
              coins: true,
              xpPoints: true,
              advancedAiUses: true,
              purchasedAiQueries: true,
            },
          });
          return fresh;
        }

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
          coins: debit.balance,
          xpPoints: updated.xpPoints,
          advancedAiUses: updated.advancedAiUses,
          purchasedAiQueries: updated.purchasedAiQueries,
        };
      }

      const claimed = await claimAdminOperationInTx(
        tx,
        id_usuario,
        purchaseUuid,
        "shop-ai",
        "Resgate admin: Consulta Extra de IA",
      );
      if (!claimed) {
        return {
          coins: usuario.coins,
          xpPoints: usuario.xpPoints,
          advancedAiUses: usuario.advancedAiUses,
          purchasedAiQueries: usuario.purchasedAiQueries,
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
    }, INTERACTIVE_TRANSACTION_OPTIONS);

    if (!txResult) {
      return { success: false, error: "Usuário não encontrado" };
    }

    const { coins, xpPoints, unlockedAchievements, newlyUnlockedThemes } =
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
      newlyUnlockedThemes,
    };
  } catch (error) {
    if (error instanceof InsufficientCoinsError) {
      return { success: false, error: "Moedas insuficientes" };
    }
    throw error;
  }
}
