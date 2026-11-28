"use client";

import { useCallback, useEffect, useState } from "react";
import type { DashboardSummary } from "@/lib/dashboard";

type State =
  | { status: "loading"; data: null; error: null }
  | { status: "success"; data: DashboardSummary; error: null }
  | { status: "error"; data: null; error: string };

function getBrowserTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return "";
  }
}

async function fetchSummary(): Promise<DashboardSummary> {
  const tz = getBrowserTimeZone();
  const res = await fetch(
    `/api/dashboard/summary${tz ? `?tz=${encodeURIComponent(tz)}` : ""}`,
    { cache: "no-store" },
  );
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "Não foi possível carregar o resumo.");
  }
  return (await res.json()) as DashboardSummary;
}

/** Fonte única de dados do dashboard (GET /api/dashboard/summary). */
export function useDashboardSummary(enabled = true) {
  const [state, setState] = useState<State>({
    status: "loading",
    data: null,
    error: null,
  });

  const reload = useCallback(async () => {
    setState({ status: "loading", data: null, error: null });
    try {
      const data = await fetchSummary();
      setState({ status: "success", data, error: null });
    } catch (error) {
      setState({
        status: "error",
        data: null,
        error: error instanceof Error ? error.message : "Erro inesperado.",
      });
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;

    let active = true;
    fetchSummary()
      .then((data) => {
        if (active) setState({ status: "success", data, error: null });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setState({
          status: "error",
          data: null,
          error: error instanceof Error ? error.message : "Erro inesperado.",
        });
      });

    return () => {
      active = false;
    };
  }, [enabled]);

  return { ...state, reload };
}
