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

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json(
      { error: "Corpo da requisição inválido" },
      { status: 400 },
    );
  }
  const { item, purchaseUuid } = body as {
    item?: unknown;
    purchaseUuid?: unknown;
  };

  if (item !== "streak-shield") {
    return NextResponse.json({ error: "Item inválido" }, { status: 400 });
  }

  if (!isValidUuid(purchaseUuid)) {
    return NextResponse.json(
      { error: "purchaseUuid inválido ou ausente" },
      { status: 400 },
    );
  }

  const adminModeCookie =
    (await cookies()).get("admin_mode_enabled")?.value === "true";

  const cost = 500;
  const idempotencyKey = `purchase:${id_usuario}:${item}:${purchaseUuid}`;

  try {
    const txResult = await prisma.$transaction(async (tx) => {
      const usuario = await tx.usuario.findUnique({
        where: { id_usuario },
        select: { coins: true, xpPoints: true, streakShields: true, role: true },
      });

      if (!usuario) {
        return null;
      }

      const isAdmin = usuario.role === "USER_ADMIN" && adminModeCookie;

      if (!isAdmin) {
        const debit = await debitCoinsInTxWithResult(
          tx,
          id_usuario,
          cost,
          idempotencyKey,
          {
            referenceType: "shop_item",
            referenceId: item,
            description: "Compra: Escudo de Streak",
          },
        );

        if (!debit.applied) {
          const fresh = await tx.usuario.findUnique({
            where: { id_usuario },
            select: { coins: true, xpPoints: true, streakShields: true },
          });
          return fresh;
        }

        const updated = await tx.usuario.update({
          where: { id_usuario },
          data: {
            streakShields: { increment: 1 },
            totalShopPurchases: { increment: 1 },
          },
          select: { xpPoints: true, streakShields: true },
        });

        return {
          coins: debit.balance,
          xpPoints: updated.xpPoints,
          streakShields: updated.streakShields,
        };
      }

      const claimed = await claimAdminOperationInTx(
        tx,
        id_usuario,
        purchaseUuid,
        "shop-shield",
        "Resgate admin: Escudo de Streak",
      );
      if (!claimed) {
        return {
          coins: usuario.coins,
          xpPoints: usuario.xpPoints,
          streakShields: usuario.streakShields,
        };
      }

      const updated = await tx.usuario.update({
        where: { id_usuario },
        data: {
          streakShields: { increment: 1 },
        },
        select: { coins: true, xpPoints: true, streakShields: true },
      });

      return updated;
    }, INTERACTIVE_TRANSACTION_OPTIONS);

    if (!txResult) {
      return NextResponse.json(
        { error: "Usuário não encontrado" },
        { status: 404 },
      );
    }

    const { unlockedAchievements, newlyUnlockedThemes } = await syncAchievements(
      id_usuario,
    ).catch(() => ({
      unlockedAchievements: [],
      newlyUnlockedThemes: [],
    }));

    let finalCoins = txResult.coins;
    let finalXpPoints = txResult.xpPoints;
    if (
      unlockedAchievements.some(
        (a) => a.xpReward > 0 || a.coinReward > 0,
      )
    ) {
      const fresh = await prisma.usuario.findUnique({
        where: { id_usuario },
        select: { coins: true, xpPoints: true },
      });
      if (fresh) {
        finalCoins = fresh.coins;
        finalXpPoints = fresh.xpPoints;
      }
    }

    return NextResponse.json({
      success: true,
      item,
      coins: finalCoins,
      xpPoints: finalXpPoints,
      streakShields: txResult.streakShields,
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
