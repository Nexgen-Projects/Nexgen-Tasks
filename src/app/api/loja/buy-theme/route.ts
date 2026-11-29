import { NextResponse } from "next/server";
import { syncAchievements } from "@/lib/achievements";
import {
  debitCoinsInTx,
  InsufficientCoinsError,
  isValidUuid,
} from "@/lib/coins";
import { prisma } from "@/lib/prisma";
import { getUsuarioId } from "@/lib/usuario";
import { cookies } from "next/headers";

export async function POST(req: Request) {
  const id_usuario = await getUsuarioId();
  if (!id_usuario) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const { theme, purchaseUuid } = await req.json();
  if (theme !== "emerald") {
    return NextResponse.json({ error: "Tema inválido" }, { status: 400 });
  }

  if (!isValidUuid(purchaseUuid)) {
    return NextResponse.json(
      { error: "purchaseUuid inválido ou ausente" },
      { status: 400 },
    );
  }

  const adminModeCookie =
    (await cookies()).get("admin_mode_enabled")?.value === "true";

  const cost = 1000;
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
        return {
          alreadyOwned: true,
          coins: usuario.coins,
          xpPoints: usuario.xp_points,
          unlockedThemes: Array.from(unlockedThemes),
          currentTheme: usuario.current_theme,
        };
      }

      let finalCoins = usuario.coins;
      if (!isAdmin) {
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
          currentTheme: usuario.current_theme ?? theme,
          ...(!isAdmin ? { totalShopPurchases: { increment: 1 } } : {}),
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
      return NextResponse.json(
        { error: "Usuário não encontrado" },
        { status: 404 },
      );
    }

    const unlockedAchievements = txResult.alreadyOwned
      ? []
      : await syncAchievements(id_usuario).catch(() => []);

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
      alreadyOwned: txResult.alreadyOwned,
      coins: finalCoins,
      xpPoints: finalXpPoints,
      unlockedThemes: txResult.unlockedThemes,
      currentTheme: txResult.currentTheme,
      unlockedAchievements,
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
