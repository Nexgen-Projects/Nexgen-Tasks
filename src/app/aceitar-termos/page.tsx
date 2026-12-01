"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import NexgenLogo from "@/components/NexgenLogo";

export default function AcceptTermsPage() {
  const router = useRouter();
  const { update } = useSession();
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [checkingIntent, setCheckingIntent] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function finishAcceptance(body: Record<string, boolean>) {
    const response = await fetch("/api/legal/accept", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!response.ok) return false;

    // Atualiza o JWT antes da navegação para o proxy reconhecer o novo aceite.
    await update();
    router.replace("/dashboard");
    router.refresh();
    return true;
  }

  useEffect(() => {
    let active = true;

    void (async () => {
      const response = await fetch("/api/legal/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      if (response.ok) {
        await update();
        router.replace("/dashboard");
        router.refresh();
        return;
      }

      if (active) {
        setCheckingIntent(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [router, update]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();

    if (!acceptedTerms || submitting) return;

    setSubmitting(true);
    setError("");
    const accepted = await finishAcceptance({ acceptedTerms: true });

    if (!accepted) {
      setError("Não foi possível registrar seu aceite. Tente novamente.");
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-8">
      <section className="w-full max-w-md rounded-3xl border border-[var(--subbackground)] bg-[var(--bgcard)] p-6 shadow-lg sm:p-8">
        <NexgenLogo className="mx-auto h-14 w-14" />
        <div className="mt-5 text-center">
          <ShieldCheck className="mx-auto h-6 w-6 text-[var(--primary)]" aria-hidden />
          <h1 className="mt-2 text-2xl font-bold text-[var(--text)]">
            Confirme os documentos legais
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--subText)]">
            Para continuar usando o Nexgen Tasks, leia e aceite os Termos de Uso e a Política de Privacidade.
          </p>
        </div>

        {checkingIntent ? (
          <div className="mt-6 space-y-3" aria-live="polite">
            <div className="h-4 animate-pulse rounded bg-[var(--subbackground)]" />
            <div className="h-10 animate-pulse rounded-xl bg-[var(--subbackground)]" />
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {error && (
              <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-sm font-medium text-red-500">
                {error}
              </p>
            )}

            <div className="flex items-start gap-3 rounded-2xl border border-[var(--subbackground)] bg-[var(--background)] p-4">
              <input
                id="accept-terms"
                type="checkbox"
                checked={acceptedTerms}
                onChange={(event) => setAcceptedTerms(event.target.checked)}
                required
                className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--primary)]"
              />
              <label htmlFor="accept-terms" className="cursor-pointer text-sm leading-relaxed text-[var(--subText)]">
                Li e aceito os <Link href="/termos" className="font-semibold text-[var(--primary)] underline-offset-2 hover:underline">Termos de Uso</Link> e a <Link href="/privacidade" className="font-semibold text-[var(--primary)] underline-offset-2 hover:underline">Política de Privacidade</Link>.
              </label>
            </div>

            <button
              type="submit"
              disabled={!acceptedTerms || submitting}
              className="w-full rounded-full bg-[var(--button)] px-4 py-3 text-sm font-bold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? "Registrando..." : "Aceitar e continuar"}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
