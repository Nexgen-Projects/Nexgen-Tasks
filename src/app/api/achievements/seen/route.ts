import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getUsuarioId } from "@/lib/usuario";

export async function POST(req: Request) {
  const userId = await getUsuarioId();
  if (!userId) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  // Mark all unseen achievements as seen (or specific one if achievementId provided)
  const body = (await req.json().catch(() => ({}))) as {
    achievementId?: string;
  };
  const seenAt = new Date();

  if (body.achievementId) {
    await prisma.userAchievement.updateMany({
      where: {
        userId,
        achievementId: body.achievementId,
        seenAt: null,
        achievement: { isActive: true },
      },
      data: { seenAt },
    });
  } else {
    // Mark all unseen
    await prisma.userAchievement.updateMany({
      where: { userId, seenAt: null, achievement: { isActive: true } },
      data: { seenAt },
    });
  }

  return NextResponse.json({ success: true });
}
