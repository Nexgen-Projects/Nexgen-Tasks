/**
 * src/lib/payment-return.ts
 *
 * Regras puras do aviso de retorno do Checkout Pro (`/loja?payment=...`).
 * Sem React/Next: a mesma lógica é usada pelo componente e pelos testes.
 */

export type PaymentReturnStatus = "success" | "pending" | "failure";

export function parsePaymentReturnStatus(
  value: string | null | undefined,
): PaymentReturnStatus | null {
  return value === "success" || value === "pending" || value === "failure"
    ? value
    : null;
}

/**
 * Chave de identidade do aviso baseada em todos os parâmetros do retorno.
 *
 * O Mercado Pago acrescenta `collection_id`, `payment_id`, `status`, entre
 * outros. Normalizar a ordem garante que uma nova compra (novo
 * `collection_id`/`payment_id`) produza uma chave diferente, fazendo o aviso
 * reaparecer mesmo quando `payment` continua `success`.
 */
export function buildPaymentNoticeKey(search: string): string {
  const trimmed = search.startsWith("?") ? search.slice(1) : search;
  if (!trimmed) return "";

  const params = new URLSearchParams(trimmed);
  return [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
}

/**
 * `true` apenas quando o usuário dispensou exatamente o retorno atual.
 * Uma chave diferente (nova compra) volta a exibir o aviso.
 */
export function isPaymentNoticeDismissed(
  noticeKey: string,
  dismissedKey: string | null,
): boolean {
  return noticeKey.length > 0 && dismissedKey === noticeKey;
}
