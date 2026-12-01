"use client";

import { useState } from "react";
import Link from "next/link";
import { Coins, Flame, Loader2, ShoppingBag } from "lucide-react";
import { toast } from "react-toastify";
import type { GamificationStats } from "@/lib/gamification";
import type { StreakRecoveryOffer } from "@/lib/streak-recovery";

interface StreakRecoveryCardProps {
  offer: StreakRecoveryOffer;
  onRestored: () => void;
}

interface RecoverResponse {
  restored?: boolean;
  previousStreak?: number;
  coins?: number;
  gamification?: GamificationStats;
  error?: string;
  available?: number;
  required?: number;
}

/**
 * Oferta de Restauração de Ofensiva no dashboard.
 *
 * Some sozinha quando a janela expira (virada do dia) ou depois de restaurar:
 * não há botão de dispensar, justamente para não perder o prazo por engano.
 */
export default function StreakRecoveryCard({
  offer,
  onRestored,
}: StreakRecoveryCardProps) {
  const [restoring, setRestoring] = useState(false);
  const missingCoins = Math.max(0, offer.cost - offer.coins);

  async function handleRestore() {
    if (restoring || !offer.canAfford) return;

    setRestoring(true);
    try {
      const res = await fetch("/api/gamification/recover-streak", {
        method: "POST",
      });
      const data = (await res.json().catch(() => null)) as
        | RecoverResponse
        | null;

      if (!res.ok || !data?.restored) {
        toast.error(
          data?.error ?? "Não foi possível restaurar a ofensiva.",
        );
        // 409 = oferta já não vale mais (restaurada em outra aba, tarefa
        // concluída etc.): recarrega para o card sumir.
        if (res.status === 409) onRestored();
        return;
      }

      const days = data.previousStreak ?? offer.previousStreak;
      toast.success(
        `Ofensiva de ${days} ${days === 1 ? "dia" : "dias"} restaurada`,
      );

      if (data.gamification) {
        window.dispatchEvent(
          new CustomEvent("gamification:update", {
            detail: data.gamification,
          }),
        );
      }

      onRestored();
    } catch {
      toast.error("Falha de conexão. Tente novamente.");
    } finally {
      setRestoring(false);
    }
  }

  return (
    <section
      aria-labelledby="streak-recovery-title"
      className="rounded-[24px] border border-[var(--subbackground)] bg-[var(--bgcard)] p-4 shadow-sm sm:p-5"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-500/10 text-orange-500">
            <Flame className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h2
              id="streak-recovery-title"
              className="text-sm font-bold text-[var(--text)] sm:text-base"
            >
              Sua ofensiva de {offer.previousStreak}{" "}
              {offer.previousStreak === 1 ? "dia" : "dias"} foi interrompida
            </h2>
            <p className="mt-1 text-sm text-[var(--subText)]">
              Restaure por {offer.cost} moedas antes do fim do dia. Você tem{" "}
              {offer.coins}.
            </p>
            {!offer.canAfford && (
              <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[var(--subText)]">
                <Coins className="h-3.5 w-3.5 text-amber-500" aria-hidden />
                Faltam {missingCoins} moedas.
              </p>
            )}
          </div>
        </div>

        <div className="w-full shrink-0 sm:w-auto">
          {offer.canAfford ? (
            <button
              type="button"
              onClick={handleRestore}
              disabled={restoring}
              aria-busy={restoring}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[var(--button)] px-5 text-sm font-bold text-white transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bgcard)] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              {restoring ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <Flame className="h-4 w-4" aria-hidden />
              )}
              {restoring
                ? "Restaurando..."
                : `Restaurar por ${offer.cost} moedas`}
            </button>
          ) : (
            <Link
              href="/loja"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[var(--button)] px-5 text-sm font-bold text-white transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bgcard)] sm:w-auto"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden />
              Comprar moedas
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
