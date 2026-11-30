import { NextResponse } from "next/server";
import {
  FRIENDS_SEARCH_MIN_LENGTH,
  normalizeFriendSearchQuery,
} from "@/lib/friends";
import { searchUsersForFriendship } from "@/lib/friends-data";
import { getUsuarioId } from "@/lib/usuario";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const userId = await getUsuarioId();

  if (!userId) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const query = normalizeFriendSearchQuery(searchParams.get("q"));

  if (query.length < FRIENDS_SEARCH_MIN_LENGTH) {
    return NextResponse.json({
      results: [],
      minLength: FRIENDS_SEARCH_MIN_LENGTH,
    });
  }

  try {
    const results = await searchUsersForFriendship(userId, query);
    return NextResponse.json({ results });
  } catch {
    return NextResponse.json(
      { error: "Não foi possível buscar usuários" },
      { status: 500 },
    );
  }
}
