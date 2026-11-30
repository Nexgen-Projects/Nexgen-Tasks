import { NextResponse } from "next/server";
import {
  clampCoinHistoryLimit,
  decodeCoinCursor,
  parseCoinHistoryFilter,
} from "@/lib/coin-history";
import { fetchCoinHistoryPage } from "@/lib/coin-history-query";
import { getUsuarioId } from "@/lib/usuario";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const userId = await getUsuarioId();

  if (!userId) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const filter = parseCoinHistoryFilter(searchParams.get("filter"));
  const limit = clampCoinHistoryLimit(searchParams.get("limit"));
  const cursorParam = searchParams.get("cursor");
  const cursor = cursorParam ? decodeCoinCursor(cursorParam) : null;

  if (cursorParam && !cursor) {
    return NextResponse.json(
      { error: "Cursor de paginação inválido" },
      { status: 400 },
    );
  }

  try {
    const page = await fetchCoinHistoryPage(userId, {
      filter,
      limit,
      cursor,
    });

    return NextResponse.json(page);
  } catch {
    return NextResponse.json(
      { error: "Não foi possível carregar o histórico de moedas" },
      { status: 500 },
    );
  }
}
