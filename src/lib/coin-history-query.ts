import {
  getNextCoinCursor,
  type CoinHistoryCursor,
  type CoinHistoryEntry,
  type CoinHistoryFilter,
} from "@/lib/coin-history";
import { prisma } from "@/lib/prisma";

export interface CoinHistoryPageResult {
  items: CoinHistoryEntry[];
  nextCursor: string | null;
}

interface FetchCoinHistoryPageOptions {
  filter: CoinHistoryFilter;
  limit: number;
  cursor: CoinHistoryCursor | null;
}

/**
 * Consulta compartilhada entre a página (primeira página via SSR) e a API
 * (filtros e "Carregar mais"). O `userId` sempre vem da sessão do chamador.
 */
export async function fetchCoinHistoryPage(
  userId: number,
  options: FetchCoinHistoryPageOptions,
): Promise<CoinHistoryPageResult> {
  const { filter, limit, cursor } = options;

  // `amount = 0` são marcadores internos do Modo Admin (`admin_test`);
  // nunca entram no extrato. Ganhos e gastos usam o sinal do lançamento.
  const amountFilter =
    filter === "income"
      ? { gt: 0 }
      : filter === "expense"
        ? { lt: 0 }
        : { not: 0 };

  const cursorDate = cursor ? new Date(cursor.createdAt) : null;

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

  return {
    items: page.map((row) => ({
      id: row.id,
      type: row.type,
      amount: row.amount,
      balanceAfter: row.balanceAfter,
      description: row.description,
      createdAt: row.createdAt.toISOString(),
    })),
    nextCursor: rows.length > limit ? getNextCoinCursor(rows, limit) : null,
  };
}
