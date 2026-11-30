import { NextResponse } from "next/server";
import { loadFriendsOverview } from "@/lib/friends-data";
import { getUsuarioId } from "@/lib/usuario";

export const dynamic = "force-dynamic";

export async function GET() {
  const userId = await getUsuarioId();

  if (!userId) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  try {
    const overview = await loadFriendsOverview(userId);
    return NextResponse.json(overview);
  } catch {
    return NextResponse.json(
      { error: "Não foi possível carregar seus amigos" },
      { status: 500 },
    );
  }
}
