"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Clock, X, XCircle } from "lucide-react";
import {
  buildPaymentNoticeKey,
  isPaymentNoticeDismissed,
  parsePaymentReturnStatus,
} from "@/lib/payment-return";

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
 *
 * Fechar o aviso é imediato: o estado `dismissedKey` esconde o card no mesmo
 * render e a URL é limpa com `window.history.replaceState`, sem esperar uma
 * navegação do App Router. Precisa ficar dentro de `<Suspense>` porque usa
 * `useSearchParams` em uma página estática no Next 16.
 */
export default function PaymentReturnNotice({
  onRefreshBalance,
}: PaymentReturnNoticeProps) {
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const noticeKey = buildPaymentNoticeKey(search);
  const status = parsePaymentReturnStatus(searchParams.get("payment"));
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  // O estado guarda QUAL retorno foi dispensado (a chave completa dos params),
  // não um booleano. Um novo retorno na mesma sessão tem chave diferente e o
  // aviso reaparece sozinho, sem efeito de reset e sem render em cascata.
  const dismissed = isPaymentNoticeDismissed(noticeKey, dismissedKey);

  useEffect(() => {
    if (dismissed || status !== "success" || !onRefreshBalance) return;

    void onRefreshBalance();
    const timer = window.setTimeout(() => {
      void onRefreshBalance();
    }, 5000);

    return () => window.clearTimeout(timer);
  }, [dismissed, status, onRefreshBalance]);

  if (!status || dismissed) return null;

  const { Icon, title, description, tone, iconTone } = NOTICE_META[status];

  function handleDismiss() {
    // 1) Esconde no mesmo render, sem depender da navegação.
    setDismissedKey(noticeKey);

    // 2) Remove payment/collection_id/payment_id/status/... da URL sem
    //    disparar uma navegação assíncrona do App Router.
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", "/loja");
    }
  }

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
        onClick={handleDismiss}
        aria-label="Dispensar aviso de pagamento"
        className="inline-flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-full p-2 text-(--subText) transition hover:bg-(--subbackground) hover:text-(--text)"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
