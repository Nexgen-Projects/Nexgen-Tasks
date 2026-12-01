import { NextResponse } from "next/server";
import { claimAdminOperationInTx } from "@/lib/admin-operation";
import { syncAchievements } from "@/lib/achievements";
import {
  debitCoinsInTxWithResult,
  InsufficientCoinsError,
  isValidUuid,
} from "@/lib/coins";
import { prisma } from "@/lib/prisma";
import { INTERACTIVE_TRANSACTION_OPTIONS } from "@/lib/prisma-transaction";
import { getUsuarioId } from "@/lib/usuario";
import { cookies } from "next/headers";

export async function POST(req: Request) {
  const id_usuario = await getUsuarioId();
  if (!id_usuario) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  let purchaseUuid: unknown;
  try {
    const body = await req.json();
    purchaseUuid = body?.purchaseUuid;
  } catch {
    purchaseUuid = undefined;
  }

  if (!isValidUuid(purchaseUuid)) {
    return NextResponse.json(
      { error: "purchaseUuid inválido ou ausente" },
      { status: 400 },
    );
  }

  const adminModeCookie =
    (await cookies()).get("admin_mode_enabled")?.value === "true";

  const cost = 300;
  const idempotencyKey = `purchase:${id_usuario}:reward-multiplier:${purchaseUuid}`;

  try {
    const txResult = await prisma.$transaction(async (tx) => {
      const usuario = await tx.usuario.findUnique({
        where: { id_usuario },
        select: {
          coins: true,
          xpPoints: true,
          level: true,
          xpMultiplierExpiresAt: true,
          role: true,
        },
      });

      if (!usuario) return { notFound: true as const };

      const isAdmin = usuario.role === "USER_ADMIN" && adminModeCookie;

      if (!isAdmin && usuario.level < 2) {
        return { levelTooLow: true as const };
      }

      if (!isAdmin) {
        const debit = await debitCoinsInTxWithResult(
          tx,
          id_usuario,
          cost,
          idempotencyKey,
          {
            referenceType: "shop_item",
            referenceId: "reward-multiplier",
            description: "Compra: Multiplicador de recompensas",
          },
        );

        if (!debit.applied) {
          const fresh = await tx.usuario.findUnique({
            where: { id_usuario },
            select: {
              coins: true,
              xpPoints: true,
              level: true,
              xpMultiplierExpiresAt: true,
            },
          });
          return fresh
            ? {
                notFound: false as const,
                levelTooLow: false as const,
                ...fresh,
              }
            : { notFound: true as const };
        }

        const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
        const updated = await tx.usuario.update({
          where: { id_usuario },
          data: {
            xpMultiplierExpiresAt: expiresAt,
            totalShopPurchases: { increment: 1 },
          },
          select: { xpPoints: true, level: true, xpMultiplierExpiresAt: true },
        });

        return {
          notFound: false as const,
          levelTooLow: false as const,
          coins: debit.balance,
          xpPoints: updated.xpPoints,
          level: updated.level,
          xpMultiplierExpiresAt: updated.xpMultiplierExpiresAt,
        };
      }

      const claimed = await claimAdminOperationInTx(
        tx,
        id_usuario,
        purchaseUuid,
        "shop-multiplier",
        "Resgate admin: Multiplicador de recompensas",
      );
      if (!claimed) {
        return {
          notFound: false as const,
          levelTooLow: false as const,
          coins: usuario.coins,
          xpPoints: usuario.xpPoints,
          level: usuario.level,
          xpMultiplierExpiresAt: usuario.xpMultiplierExpiresAt,
        };
      }

      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const updated = await tx.usuario.update({
        where: { id_usuario },
        data: { xpMultiplierExpiresAt: expiresAt },
        select: {
          coins: true,
          xpPoints: true,
          level: true,
          xpMultiplierExpiresAt: true,
        },
      });

      return {
        notFound: false as const,
        levelTooLow: false as const,
        ...updated,
      };
    }, INTERACTIVE_TRANSACTION_OPTIONS);

    if (txResult.notFound) {
      return NextResponse.json(
        { error: "Usuário não encontrado" },
        { status: 404 },
      );
    }

    if (txResult.levelTooLow) {
      return NextResponse.json({ error: "Requer nível 2" }, { status: 400 });
    }

    const { unlockedAchievements, newlyUnlockedThemes } = await syncAchievements(
      id_usuario,
    ).catch(() => ({
      unlockedAchievements: [],
      newlyUnlockedThemes: [],
    }));

    let finalCoins = txResult.coins;
    let finalXpPoints = txResult.xpPoints;
    let finalLevel = txResult.level;
    if (
      unlockedAchievements.some(
        (a) => a.xpReward > 0 || a.coinReward > 0,
      )
    ) {
      const fresh = await prisma.usuario.findUnique({
        where: { id_usuario },
        select: { coins: true, xpPoints: true, level: true },
      });
      if (fresh) {
        finalCoins = fresh.coins;
        finalXpPoints = fresh.xpPoints;
        finalLevel = fresh.level;
      }
    }

    return NextResponse.json({
      success: true,
      coins: finalCoins,
      xpPoints: finalXpPoints,
      level: finalLevel,
      xpMultiplierExpiresAt: txResult.xpMultiplierExpiresAt,
      unlockedAchievements,
      newlyUnlockedThemes,
    });
  } catch (error) {
    if (error instanceof InsufficientCoinsError) {
      return NextResponse.json(
        { error: "Moedas insuficientes" },
        { status: 400 },
      );
    }
    throw error;
  }
}
