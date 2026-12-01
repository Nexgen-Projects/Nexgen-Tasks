"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Clock, X, XCircle } from "lucide-react";

type PaymentReturnStatus = "success" | "pending" | "failure";

const NOTICE_META = {
  success: {
    Icon: CheckCircle2,
    title: "Pagamento aprovado",
    description:
      "Estamos creditando suas moedas. O saldo é atualizado em instantes.",
    tone: "border-emerald-500/40 bg-emerald-500/10",
    iconTone: "text-emerald-600",
  },
  pending: {
    Icon: Clock,
    title: "Pagamento pendente",
    description:
      "Assim que o Mercado Pago confirmar o pagamento, as moedas entram no seu saldo.",
    tone: "border-amber-500/40 bg-amber-500/10",
    iconTone: "text-amber-600",
  },
  failure: {
    Icon: XCircle,
    title: "Pagamento não concluído",
    description: "Nenhuma moeda foi cobrada. Você pode tentar novamente.",
    tone: "border-(--buttonRed)/40 bg-(--buttonRed)/10",
    iconTone: "text-(--buttonRed)",
  },
} as const;

interface PaymentReturnNoticeProps {
  onRefreshBalance?: () => void | Promise<void>;
}

/**
 * Aviso do retorno do Checkout Pro (`/loja?payment=success|pending|failure`).
 * Precisa ficar dentro de `<Suspense>`: `useSearchParams` exige isso em páginas
 * estáticas no Next 16.
 */
export default function PaymentReturnNotice({
  onRefreshBalance,
}: PaymentReturnNoticeProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const raw = searchParams.get("payment");
  const status: PaymentReturnStatus | null =
    raw === "success" || raw === "pending" || raw === "failure" ? raw : null;

  useEffect(() => {
    if (status !== "success" || !onRefreshBalance) return;

    void onRefreshBalance();
    const timer = window.setTimeout(() => {
      void onRefreshBalance();
    }, 5000);

    return () => window.clearTimeout(timer);
  }, [status, onRefreshBalance]);

  if (!status) return null;

  const { Icon, title, description, tone, iconTone } = NOTICE_META[status];

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-start gap-3 rounded-3xl border p-4 shadow-sm ${tone}`}
    >
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${iconTone}`} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-(--text)">{title}</p>
        <p className="mt-1 text-sm leading-6 text-(--subText)">{description}</p>
        {status === "success" && (
          <Link
            href="/loja/historico"
            className="mt-2 inline-flex text-sm font-semibold text-(--primary) underline-offset-2 hover:underline"
          >
            Ver extrato de moedas
          </Link>
        )}
      </div>
      <button
        type="button"
        onClick={() => router.replace("/loja")}
        aria-label="Dispensar aviso de pagamento"
        className="shrink-0 rounded-full p-2 text-(--subText) transition hover:bg-(--subbackground) hover:text-(--text)"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
