"use client";

import { useState } from "react";
import { Sparkles, Zap } from "lucide-react";
import AiRecommendationModal from "@/components/AiRecommendationModal";
import { useAiQuota } from "@/hooks/useAiQuota";

interface AiRecommendationCardProps {
  enabled?: boolean;
  className?: string;
}

/**
 * Card "O que fazer agora?" + modal de recomendação.
 * Usado na página de Tarefas e no Dashboard; a regra de cota vive em useAiQuota.
 */
export default function AiRecommendationCard({
  enabled = true,
  className = "",
}: AiRecommendationCardProps) {
  const { quota, reload } = useAiQuota(enabled);
  const [open, setOpen] = useState(false);

  const quotaContent = quota.isAdminMode ? (
    <span className="inline-flex items-center gap-1">
      Admin: Liberado
      <Zap className="h-3.5 w-3.5" aria-hidden />
    </span>
  ) : quota.canUseAi ? (
    quota.purchasedAiQueries > 0 ? (
      `${quota.purchasedAiQueries} extra${quota.purchasedAiQueries > 1 ? "s" : ""}`
    ) : (
      "1 grátis hoje"
    )
  ) : (
    "Limite diário"
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`group flex w-full items-center justify-between gap-4 rounded-[28px] border border-[var(--primary)]/20 bg-[var(--bgcard)] px-5 py-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-[var(--primary)]/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] ${className}`}
      >
        <span className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl bg-[var(--primary)]/15 text-[var(--primary)]">
            <Sparkles className="h-5 w-5" aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block text-base font-bold text-[var(--text)]">
              O que fazer agora?
            </span>
            <span className="mt-1 block text-sm text-[var(--subText)]">
              Receba uma sugestão baseada nas tarefas, agenda e backlog.
            </span>
          </span>
        </span>
        <span className="hidden rounded-full bg-[var(--subbackground)] px-4 py-2 text-xs font-bold text-[var(--text)] transition group-hover:bg-[var(--primary)] group-hover:text-white sm:inline-flex">
          {quotaContent}
        </span>
      </button>

      {open && (
        <AiRecommendationModal
          onClose={() => setOpen(false)}
          canUseAi={quota.canUseAi}
          purchasedAiQueries={quota.purchasedAiQueries}
          lastAiResponse={quota.lastAiResponse}
          lastAiQueryAt={quota.lastAiQueryAt}
          onQuotaUpdated={reload}
        />
      )}
    </>
  );
}
