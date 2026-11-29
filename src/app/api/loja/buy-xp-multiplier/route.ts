import { NextResponse } from "next/server";
import { syncAchievements } from "@/lib/achievements";
import { prisma } from "@/lib/prisma";
import { getUsuarioId } from "@/lib/usuario";
import { cookies } from "next/headers";

export async function POST() {
  const id_usuario = await getUsuarioId();
  if (!id_usuario) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const usuario = await prisma.usuario.findUnique({
    where: { id_usuario },
    select: {
      xpPoints: true,
      level: true,
      xpMultiplierExpiresAt: true,
      role: true,
    },
  });

  if (!usuario) {
    return NextResponse.json(
      { error: "Usuário não encontrado" },
      { status: 404 },
    );
  }

  const adminModeCookie =
    (await cookies()).get("admin_mode_enabled")?.value === "true";
  const isAdmin = usuario.role === "USER_ADMIN" && adminModeCookie;

  if (!isAdmin && usuario.level < 2) {
    return NextResponse.json({ error: "Requer nível 2" }, { status: 400 });
  }

  const cost = 300;
  if (!isAdmin && usuario.xpPoints < cost) {
    return NextResponse.json({ error: "XP insuficiente" }, { status: 400 });
  }

  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  const shouldTrackPurchase = !isAdmin && cost > 0;
  const updatedUsuario = await prisma.usuario.update({
    where: { id_usuario },
    data: {
      xpPoints: isAdmin ? usuario.xpPoints : usuario.xpPoints - cost,
      xpMultiplierExpiresAt: expiresAt,
      ...(shouldTrackPurchase
        ? {
            totalShopPurchases: { increment: 1 },
            totalXpSpent: { increment: cost },
          }
        : {}),
    },
    select: { xpPoints: true, level: true, xpMultiplierExpiresAt: true },
  });

  const unlockedAchievements = await syncAchievements(id_usuario).catch(
    () => [],
  );
  let finalXpPoints = updatedUsuario.xpPoints;
  let finalLevel = updatedUsuario.level;
  if (unlockedAchievements.some((a) => a.xpReward > 0)) {
    const fresh = await prisma.usuario.findUnique({
      where: { id_usuario },
      select: { xpPoints: true, level: true },
    });
    if (fresh) {
      finalXpPoints = fresh.xpPoints;
      finalLevel = fresh.level;
    }
  }

  return NextResponse.json({
    success: true,
    xpPoints: finalXpPoints,
    level: finalLevel,
    xpMultiplierExpiresAt: updatedUsuario.xpMultiplierExpiresAt,
    unlockedAchievements,
  });
}
