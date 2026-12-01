"use client";

import { useCallback, useRef, useState } from "react";
import {
  CalendarCheck,
  Coins,
  Flame,
  History,
  ListChecks,
  Loader2,
  Package,
  RefreshCw,
  ShoppingBag,
  Target,
  TrendingUp,
  Trophy,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import {
  COIN_HISTORY_PAGE_SIZE,
  formatCoinAmount,
  formatCoinHistoryDate,
  getCoinAmountTone,
  getCoinHistoryDisplay,
  type CoinHistoryEntry,
  type CoinHistoryFilter,
  type CoinTypeIcon,
} from "@/lib/coin-history";

interface CoinHistoryResponse {
  items: CoinHistoryEntry[];
  nextCursor: string | null;
}

interface CoinHistoryProps {
  timezone: string;
  initialItems: CoinHistoryEntry[];
  initialNextCursor: string | null;
}

const ICONS: Record<CoinTypeIcon, LucideIcon> = {
  "list-checks": ListChecks,
  target: Target,
  "calendar-check": CalendarCheck,
  "trending-up": TrendingUp,
  trophy: Trophy,
  "shopping-bag": ShoppingBag,
  history: History,
  package: Package,
  wrench: Wrench,
  flame: Flame,
  coins: Coins,
};

const FILTERS: ReadonlyArray<{ id: CoinHistoryFilter; label: string }> = [
  { id: "all", label: "Todas" },
  { id: "income", label: "Ganhos" },
  { id: "expense", label: "Gastos" },
];

const toneIconClass = {
  income: "bg-emerald-500/10 text-emerald-500",
  expense: "bg-rose-500/10 text-rose-500",
  neutral: "bg-[var(--subbackground)] text-[var(--text)]",
} as const;

const toneLabel = {
  income: "Ganho",
  expense: "Gasto",
  neutral: "Movimentação",
} as const;

function CoinHistoryRow({
  item,
  timezone,
}: {
  item: CoinHistoryEntry;
  timezone: string;
}) {
  const display = getCoinHistoryDisplay(item.type, item.description);
  const Icon = ICONS[display.icon];
  const tone = getCoinAmountTone(item.amount);

  return (
    <li className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
      <span
        className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${toneIconClass[tone]}`}
      >
        <Icon className="h-4 w-4" aria-hidden />
      </span>

      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-semibold text-[var(--text)]">
          {display.title}
        </p>
        {display.subtitle && (
          <p className="mt-0.5 break-words text-xs text-[var(--subText)]">
            {display.subtitle}
          </p>
        )}
        <p className="mt-1 text-xs text-[var(--subText)]">
          {formatCoinHistoryDate(item.createdAt, timezone)}
        </p>
      </div>

      <div className="shrink-0 text-right">
        <p className="text-sm font-bold tabular-nums text-[var(--text)]">
          <span className="sr-only">
            {toneLabel[tone]} de {Math.abs(item.amount)} moedas.{" "}
          </span>
          <span aria-hidden>{formatCoinAmount(item.amount)}</span>
        </p>
        <p className="mt-1 whitespace-nowrap text-[11px] tabular-nums text-[var(--subText)]">
          Saldo após: {item.balanceAfter}
        </p>
      </div>
    </li>
  );
}

export default function CoinHistory({
  timezone,
  initialItems,
  initialNextCursor,
}: CoinHistoryProps) {
  const [filter, setFilter] = useState<CoinHistoryFilter>("all");
  const [items, setItems] = useState<CoinHistoryEntry[]>(initialItems);
  const [nextCursor, setNextCursor] = useState<string | null>(
    initialNextCursor,
  );
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const loadPage = useCallback(
    async (
      activeFilter: CoinHistoryFilter,
      cursor: string | null,
      mode: "replace" | "append",
    ) => {
      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;

      try {
        const params = new URLSearchParams({
          filter: activeFilter,
          limit: String(COIN_HISTORY_PAGE_SIZE),
        });
        if (cursor) params.set("cursor", cursor);

        const res = await fetch(
          `/api/coins/transactions?${params.toString()}`,
          { cache: "no-store" },
        );
        const data = (await res.json().catch(() => null)) as
          | CoinHistoryResponse
          | { error?: string }
          | null;

        if (!res.ok) {
          throw new Error(
            (data && "error" in data && data.error) ||
              "Não foi possível carregar o histórico",
          );
        }

        const page = data as CoinHistoryResponse;
        if (requestId !== requestIdRef.current) return;

        setItems((current) =>
          mode === "append" ? [...current, ...page.items] : page.items,
        );
        setNextCursor(page.nextCursor ?? null);
      } catch (err) {
        if (requestId !== requestIdRef.current) return;
        setError(
          err instanceof Error
            ? err.message
            : "Não foi possível carregar o histórico",
        );
      } finally {
        if (requestId === requestIdRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [],
  );

  function handleFilterChange(next: CoinHistoryFilter) {
    if (next === filter) return;

    setFilter(next);
    setLoading(true);
    setError(null);
    void loadPage(next, null, "replace");
  }

  function handleRetry() {
    setLoading(true);
    setError(null);
    void loadPage(filter, null, "replace");
  }

  function handleLoadMore() {
    if (!nextCursor || loadingMore) return;

    setLoadingMore(true);
    setError(null);
    void loadPage(filter, nextCursor, "append");
  }

  return (
    <section
      aria-label="Histórico de moedas"
      className="rounded-3xl border border-[var(--subbackground)] bg-[var(--bgcard)] p-4 shadow-sm sm:p-6"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="group"
          aria-label="Filtrar movimentações por tipo"
          className="flex flex-wrap gap-2"
        >
          {FILTERS.map((item) => {
            const active = item.id === filter;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleFilterChange(item.id)}
                aria-pressed={active}
                className={`inline-flex min-h-[36px] items-center rounded-full px-4 text-sm font-semibold transition ${
                  active
                    ? "bg-[var(--primary)] text-white shadow-sm"
                    : "bg-[var(--subbackground)] text-[var(--text)] hover:text-[var(--primary)]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <p className="text-xs text-[var(--subText)] sm:text-right">
          Saldo após cada movimentação
        </p>
      </div>

      <div className="mt-4">
        {loading ? (
          <div className="space-y-3" aria-busy="true">
            <span className="sr-only">Carregando histórico de moedas...</span>
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="flex items-start gap-3 py-2"
                aria-hidden
              >
                <div className="h-9 w-9 shrink-0 animate-pulse rounded-xl bg-[var(--subbackground)]" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="h-3 w-32 animate-pulse rounded-full bg-[var(--subbackground)]" />
                  <div className="h-3 w-24 animate-pulse rounded-full bg-[var(--subbackground)]" />
                </div>
                <div className="h-3 w-14 shrink-0 animate-pulse rounded-full bg-[var(--subbackground)]" />
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          error ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <p className="text-sm font-semibold text-[var(--text)]">
                {error}
              </p>
              <button
                type="button"
                onClick={handleRetry}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[var(--subbackground)] px-5 text-sm font-semibold text-[var(--text)] transition hover:text-[var(--primary)]"
              >
                <RefreshCw className="h-4 w-4" aria-hidden />
                Tentar novamente
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 py-10 text-center">
              <Coins
                className="h-8 w-8 text-[var(--subText)] opacity-70"
                aria-hidden
              />
              <p className="text-sm font-semibold text-[var(--text)]">
                Nenhuma movimentação por aqui
              </p>
              <p className="max-w-xs text-xs text-[var(--subText)]">
                Conclua tarefas, desbloqueie conquistas ou compre itens na Loja
                para movimentar suas moedas.
              </p>
            </div>
          )
        ) : (
          <>
            <ul
              aria-label="Movimentações de moedas"
              className="divide-y divide-[var(--subbackground)]"
            >
              {items.map((item) => (
                <CoinHistoryRow key={item.id} item={item} timezone={timezone} />
              ))}
            </ul>

            {error && (
              <p
                role="alert"
                className="mt-3 rounded-xl bg-rose-500/10 px-3 py-2 text-center text-xs font-semibold text-rose-500"
              >
                {error}
              </p>
            )}
          </>
        )}
      </div>

      {!loading && nextCursor && (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={handleLoadMore}
            disabled={loadingMore}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[var(--subbackground)] bg-[var(--background)] px-5 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--primary)]/40 hover:text-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loadingMore ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <RefreshCw className="h-4 w-4" aria-hidden />
            )}
            {loadingMore ? "Carregando..." : "Carregar mais"}
          </button>
        </div>
      )}
    </section>
  );
}
