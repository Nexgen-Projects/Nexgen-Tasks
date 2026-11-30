import { NextResponse } from "next/server";
import { loadFriendsSummary } from "@/lib/friends-data";
import { getUsuarioId } from "@/lib/usuario";

export const dynamic = "force-dynamic";

export async function GET() {
  const userId = await getUsuarioId();

  if (!userId) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  try {
    const summary = await loadFriendsSummary(userId);
    return NextResponse.json(summary);
  } catch {
    return NextResponse.json(
      { error: "Não foi possível carregar suas solicitações" },
      { status: 500 },
    );
  }
}
