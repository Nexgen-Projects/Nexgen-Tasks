"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AchievementCatalogWithStatus } from "@/lib/achievements";
import { AchievementGrid } from "./AchievementGrid";
import { AtividadeTab, type AtividadeApiResponse } from "./AtividadeTab";
import { MarkSeen } from "./MarkSeen";
import { TabBar, type ConquistasTabKey } from "./TabBar";

interface ConquistasTabsProps {
  initialTab: ConquistasTabKey;
  achievements: AchievementCatalogWithStatus[];
  totalXpEarned: number;
  streakCount: number;
  longestStreak: number;
  initialYear: number;
  initialTodayKey: string;
}

export function ConquistasTabs({
  initialTab,
  achievements,
  totalXpEarned,
  streakCount,
  longestStreak,
  initialYear,
  initialTodayKey,
}: ConquistasTabsProps) {
  const [activeTab, setActiveTab] = useState<ConquistasTabKey>(initialTab);
  const [hasOpenedConquistas, setHasOpenedConquistas] = useState(
    initialTab === "conquistas",
  );

  // In-memory cache per year + deduplicated in-flight promise map.
  const [cacheByYear, setCacheByYear] = useState<
    Record<number, AtividadeApiResponse>
  >({});
  const [errorByYear, setErrorByYear] = useState<Record<number, string>>({});
  const inflightRef = useRef<Map<number, Promise<void>>>(new Map());

  const ensureYear = useCallback((year: number) => {
    if (inflightRef.current.has(year)) return;

    const promise = fetch(`/api/conquistas/atividade?year=${year}`)
      .then(async (res) => {
        if (!res.ok) {
          throw new Error("Erro ao carregar dados de atividade");
        }
        const json: AtividadeApiResponse = await res.json();
        setCacheByYear((prev) => ({ ...prev, [year]: json }));
        setErrorByYear((prev) => {
          if (!(year in prev)) return prev;
          const next = { ...prev };
          delete next[year];
          return next;
        });
      })
      .catch((err) => {
        setErrorByYear((prev) => ({
          ...prev,
          [year]: err instanceof Error ? err.message : "Erro desconhecido",
        }));
      })
      .finally(() => {
        inflightRef.current.delete(year);
      });

    inflightRef.current.set(year, promise);
  }, []);

  const retryYear = useCallback(
    (year: number) => {
      setErrorByYear((prev) => {
        const next = { ...prev };
        delete next[year];
        return next;
      });
      ensureYear(year);
    },
    [ensureYear],
  );

  // Prefetch current year in background as soon as /conquistas mounts.
  useEffect(() => {
    ensureYear(initialYear);
  }, [initialYear, ensureYear]);

  const handleTabChange = useCallback((nextTab: ConquistasTabKey) => {
    setActiveTab(nextTab);
    if (nextTab === "conquistas") {
      setHasOpenedConquistas(true);
    }
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", nextTab);
      window.history.replaceState(null, "", url.toString());
    }
  }, []);

  return (
    <>
      <TabBar activeTab={activeTab} onTabChange={handleTabChange} />

      {hasOpenedConquistas && <MarkSeen />}

      {activeTab === "conquistas" ? (
        <div
          id="panel-conquistas"
          role="tabpanel"
          aria-labelledby="tab-conquistas"
        >
          <AchievementGrid
            achievements={achievements}
            totalXpEarned={totalXpEarned}
          />
        </div>
      ) : (
        <div
          id="panel-atividade"
          role="tabpanel"
          aria-labelledby="tab-atividade"
        >
          <AtividadeTab
            streakCount={streakCount}
            longestStreak={longestStreak}
            initialYear={initialYear}
            initialTodayKey={initialTodayKey}
            cacheByYear={cacheByYear}
            errorByYear={errorByYear}
            onEnsureYear={ensureYear}
            onRetryYear={retryYear}
          />
        </div>
      )}
    </>
  );
}
