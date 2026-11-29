import { NextResponse } from "next/server";
import { getAchievementsCatalogForUser } from "@/lib/achievements";
import { getUsuarioId } from "@/lib/usuario";

export const dynamic = "force-dynamic";

export async function GET() {
  const userId = await getUsuarioId();
  if (!userId) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const data = await getAchievementsCatalogForUser(userId);
  return NextResponse.json(data);
}
