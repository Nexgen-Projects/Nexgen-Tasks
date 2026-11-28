"use client";

import { useCallback, useEffect, useState } from "react";
import type { RecommendationResponse } from "@/lib/recommendation";

export type AiQuota = {
  canUseAi: boolean;
  isAdminMode: boolean;
  purchasedAiQueries: number;
  freeAiQueriesUsedToday: number;
  lastAiResponse: RecommendationResponse | null;
  lastAiQueryAt: string | null;
};

const INITIAL_QUOTA: AiQuota = {
  canUseAi: true,
  isAdminMode: false,
  purchasedAiQueries: 0,
  freeAiQueriesUsedToday: 0,
  lastAiResponse: null,
  lastAiQueryAt: null,
};

/**
 * Busca e calcula a cota do "O que fazer agora?":
 * 1 consulta grátis a cada 24h, consultas compradas na loja e bypass do modo admin.
 * Retorna null em caso de falha (o chamador mantém o estado anterior).
 */
async function fetchAiQuota(): Promise<AiQuota | null> {
  try {
    const res = await fetch("/api/gamification");
    if (!res.ok) {
      return null;
    }

    const data = await res.json();
    const purchasedAiQueries = Number(data.purchasedAiQueries ?? 0);
    const freeAiQueriesUsedToday = Number(data.freeAiQueriesUsedToday ?? 0);
    const lastAiResponse =
      data.lastAiResponse && typeof data.lastAiResponse === "object"
        ? (data.lastAiResponse as RecommendationResponse)
        : null;
    const lastAiQueryAt =
      typeof data.lastAiQueryAt === "string" ? data.lastAiQueryAt : null;

    // Checagem do cookie do modo admin no lado do cliente
    const isAdminMode =
      typeof document !== "undefined" &&
      document.cookie.includes("admin_mode_enabled=true");

    // Janela de 24 horas comparando milissegundos puros (evita problemas de fuso)
    let calculatedCanUseAi =
      freeAiQueriesUsedToday < 1 || purchasedAiQueries > 0;

    if (lastAiQueryAt) {
      const lastQueryTime = new Date(lastAiQueryAt).getTime();
      const hoursPassed = (Date.now() - lastQueryTime) / (1000 * 60 * 60);

      if (hoursPassed >= 24) {
        calculatedCanUseAi = true;
      }
    }

    return {
      // Admin tem bypass total do cooldown
      canUseAi: isAdminMode ? true : calculatedCanUseAi,
      isAdminMode,
      purchasedAiQueries,
      freeAiQueriesUsedToday,
      lastAiResponse,
      lastAiQueryAt,
    };
  } catch {
    return null;
  }
}

export function useAiQuota(enabled = true) {
  const [quota, setQuota] = useState<AiQuota>(INITIAL_QUOTA);

  const reload = useCallback(async () => {
    const next = await fetchAiQuota();
    if (next) setQuota(next);
  }, []);

  useEffect(() => {
    if (!enabled) return;

    let active = true;
    void fetchAiQuota().then((next) => {
      if (active && next) setQuota(next);
    });

    return () => {
      active = false;
    };
  }, [enabled]);

  return { quota, reload };
}
