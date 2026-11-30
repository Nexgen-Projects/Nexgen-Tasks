import { NextResponse } from "next/server";
import {
  clampCoinHistoryLimit,
  decodeCoinCursor,
  getNextCoinCursor,
  parseCoinHistoryFilter,
} from "@/lib/coin-history";
import { prisma } from "@/lib/prisma";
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

  // `amount = 0` são marcadores internos do Modo Admin (`admin_test`);
  // nunca entram no extrato. Ganhos e gastos usam o sinal do lançamento.
  const amountFilter =
    filter === "income"
      ? { gt: 0 }
      : filter === "expense"
        ? { lt: 0 }
        : { not: 0 };

  const cursorDate = cursor ? new Date(cursor.createdAt) : null;

  try {
    const rows = await prisma.coinTransaction.findMany({
      where: {
        userId,
        amount: amountFilter,
        ...(cursor && cursorDate
          ? {
              OR: [
                { createdAt: { lt: cursorDate } },
                { createdAt: cursorDate, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      select: {
        id: true,
        type: true,
        amount: true,
        balanceAfter: true,
        description: true,
        createdAt: true,
      },
    });

    const page = rows.slice(0, limit);

    return NextResponse.json({
      items: page.map((row) => ({
        id: row.id,
        type: row.type,
        amount: row.amount,
        balanceAfter: row.balanceAfter,
        description: row.description,
        createdAt: row.createdAt.toISOString(),
      })),
      nextCursor: rows.length > limit ? getNextCoinCursor(rows, limit) : null,
    });
  } catch {
    return NextResponse.json(
      { error: "Não foi possível carregar o histórico de moedas" },
      { status: 500 },
    );
  }
}
