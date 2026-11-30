"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Coins, Flame, History } from "lucide-react";
import type { GamificationStats } from "@/lib/gamification";

type Props = {
  stats?: GamificationStats | null;
};

export default function GamificationProgress({ stats: externalStats }: Props) {
  // Quando externalStats é passado pelo pai, o componente usa apenas esse valor
  // (nunca faz fetch próprio). Quando não é passado, busca via API.
  const [fetchedStats, setFetchedStats] = useState<GamificationStats | null>(null);
  const [loading, setLoading] = useState(externalStats === undefined);

  useEffect(() => {
    if (externalStats !== undefined) return;

    fetch("/api/gamification")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: GamificationStats | null) => setFetchedStats(data))
      .catch(() => setFetchedStats(null))
      .finally(() => setLoading(false));
  }, [externalStats]);

  // Escuta atualizações de gamificação disparadas por outras partes do app.
  useEffect(() => {
    function onUpdate(e: Event) {
      setFetchedStats((e as CustomEvent<GamificationStats>).detail);
    }

    window.addEventListener("gamification:update", onUpdate);
    return () => window.removeEventListener("gamification:update", onUpdate);
  }, []);

  // Prioriza a prop externa; se não houver, usa o estado buscado via fetch.
  const stats = externalStats !== undefined ? externalStats : fetchedStats;

  if (loading) {
    return (
      <div className="mt-4 space-y-3 border-t border-[var(--subbackground)] pt-4">
        <div className="h-4 w-20 animate-pulse rounded bg-[var(--subbackground)]" />
        <div className="h-2 w-full animate-pulse rounded-full bg-[var(--subbackground)]" />
      </div>
    );
  }

  if (!stats) return null;

  const hasStreak = stats.streakCount > 0;

  return (
    <div className="mt-4 space-y-3 border-t border-[var(--subbackground)] pt-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Flame
            className={`h-4 w-4 ${
              hasStreak ? "text-orange-500" : "text-[var(--subText)] opacity-40"
            }`}
            aria-hidden
          />
          <span
            className={`text-xs font-semibold ${
              hasStreak ? "text-[var(--text)]" : "text-[var(--subText)]"
            }`}
          >
            {hasStreak ? `${stats.streakCount} ${stats.streakCount === 1 ? "dia" : "dias"}` : "0 dias"}
          </span>
        </div>

        <Link
          href="/loja/historico"
          aria-label={`Ver histórico de moedas (${stats.coins ?? 0} moedas)`}
          className="-mx-1 inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-1 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--subbackground)] hover:text-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/45"
        >
          <Coins className="h-4 w-4 shrink-0 text-amber-500" aria-hidden />
          <span className="whitespace-nowrap">{stats.coins ?? 0} moedas</span>
          <History
            className="h-3.5 w-3.5 shrink-0 text-[var(--subText)]"
            aria-hidden
          />
        </Link>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="font-bold text-[var(--primary)]">Nv. {stats.level}</span>
          <span className="text-[var(--subText)]">
            {stats.xpInCurrentLevel} / {stats.xpForNextLevel} XP
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-[var(--subbackground)]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[var(--primary)] to-[var(--secondary)] transition-all duration-500"
            style={{ width: `${stats.progressPercent}%` }}
          />
        </div>
      </div>
    </div>
  );
}
