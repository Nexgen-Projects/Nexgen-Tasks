/**
 * src/lib/mercadopago.ts
 *
 * Integração mínima com a API REST do Mercado Pago (Checkout Pro) usando
 * `fetch`, sem SDK e sem dependência nova.
 *
 * Regras importantes:
 *   - Nenhuma variável de ambiente é lida no escopo do módulo. As rotas leem
 *     `process.env` em runtime, então `npm run build` funciona sem token.
 *   - O webhook nunca confia no payload: a rota consulta `GET /v1/payments/{id}`
 *     antes de creditar. Aqui ficam apenas helpers puros + chamadas HTTP.
 *   - Os helpers puros são testáveis por `node --experimental-strip-types`.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

const MERCADO_PAGO_API_BASE = "https://api.mercadopago.com";

/** Status aceitos pela coluna `payment_order.status` (CHECK do banco). */
export const PAYMENT_ORDER_STATUSES = [
  "pending",
  "in_process",
  "authorized",
  "approved",
  "rejected",
  "cancelled",
  "refunded",
  "charged_back",
  "in_mediation",
  "failed",
] as const;

export type PaymentOrderStatus = (typeof PAYMENT_ORDER_STATUSES)[number];

export type AppUrlEnv = {
  NEXT_PUBLIC_APP_URL?: string | null;
  VERCEL_URL?: string | null;
  NEXTAUTH_URL?: string | null;
};

export type BackUrls = {
  success: string;
  pending: string;
  failure: string;
};

export type BuildPreferenceInput = {
  orderId: string;
  packageId: string;
  packageName: string;
  coinsAmount: number;
  amountBrlCents: number;
  payerEmail: string;
  notificationUrl: string;
  backUrls: BackUrls;
};

export type PreferenceItem = {
  id: string;
  title: string;
  description: string;
  quantity: number;
  currency_id: "BRL";
  unit_price: number;
};

export type MercadoPagoPreferencePayload = {
  items: PreferenceItem[];
  payer: { email: string };
  external_reference: string;
  notification_url: string;
  back_urls: BackUrls;
  payment_methods: { installments: number };
  statement_descriptor: string;
  metadata: {
    order_id: string;
    package_id: string;
    coins_amount: number;
  };
  auto_return?: "approved";
};

export type MercadoPagoPreferenceResponse = {
  id?: string | null;
  init_point?: string | null;
  sandbox_init_point?: string | null;
};

export type MercadoPagoPayment = {
  id: number | string;
  status?: string | null;
  external_reference?: string | null;
  currency_id?: string | null;
  transaction_amount?: number | null;
};

export type PaymentOrderForValidation = {
  id: string;
  amountBrlCents: number;
};

export type PaymentValidationResult =
  | { ok: true; paymentId: string }
  | { ok: false; reason: string };

export class MercadoPagoApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "MercadoPagoApiError";
    this.status = status;
  }
}

/**
 * Resolve a URL pública do app para `back_urls` e `notification_url`.
 * Ordem: NEXT_PUBLIC_APP_URL -> VERCEL_URL (preview) -> NEXTAUTH_URL -> localhost.
 */
export function resolveAppBaseUrl(env: AppUrlEnv): string {
  const candidates = [
    env.NEXT_PUBLIC_APP_URL,
    env.VERCEL_URL ? `https://${env.VERCEL_URL}` : null,
    env.NEXTAUTH_URL,
  ];

  for (const candidate of candidates) {
    const value = candidate?.trim();
    if (value) return value.replace(/\/+$/, "");
  }

  return "http://localhost:3000";
}

export function buildBackUrls(baseUrl: string): BackUrls {
  const base = baseUrl.trim().replace(/\/+$/, "");
  return {
    success: `${base}/loja?payment=success`,
    pending: `${base}/loja?payment=pending`,
    failure: `${base}/loja?payment=failure`,
  };
}

/**
 * Payload da preferência do Checkout Pro.
 *
 * `auto_return` só é enviado quando `back_urls.success` é HTTPS: o Mercado Pago
 * rejeita o campo (HTTP 400) quando a URL de retorno é HTTP, o que acontece em
 * testes locais. Parcelamento travado em 1x.
 */
export function buildPreferencePayload(
  input: BuildPreferenceInput,
): MercadoPagoPreferencePayload {
  const unitPrice = Math.round(input.amountBrlCents) / 100;

  const payload: MercadoPagoPreferencePayload = {
    items: [
      {
        id: input.packageId,
        title: `Pacote ${input.packageName} - ${input.coinsAmount} moedas`,
        description: `${input.coinsAmount} moedas do Nexgen Tasks`,
        quantity: 1,
        currency_id: "BRL",
        unit_price: unitPrice,
      },
    ],
    payer: { email: input.payerEmail },
    external_reference: input.orderId,
    notification_url: input.notificationUrl,
    back_urls: input.backUrls,
    payment_methods: { installments: 1 },
    statement_descriptor: "NEXGEN TASKS",
    metadata: {
      order_id: input.orderId,
      package_id: input.packageId,
      coins_amount: input.coinsAmount,
    },
  };

  if (input.backUrls.success.startsWith("https://")) {
    payload.auto_return = "approved";
  }

  return payload;
}

export function isMercadoPagoSandboxToken(token: string | null | undefined) {
  return typeof token === "string" && token.startsWith("TEST-");
}

/**
 * Escolhe o link de checkout. Token de teste usa `sandbox_init_point` quando
 * existir; produção e fallback usam `init_point`. Retorna null se nenhuma URL
 * válida vier da API.
 */
export function selectCheckoutUrl(
  preference: MercadoPagoPreferenceResponse,
  isSandbox: boolean,
): string | null {
  const candidate =
    (isSandbox && preference.sandbox_init_point) || preference.init_point;

  if (typeof candidate !== "string") return null;
  const url = candidate.trim();
  if (!/^https?:\/\//i.test(url)) return null;
  return url;
}

export function parseSignatureHeader(
  header: string | null | undefined,
): { ts: string; v1: string } | null {
  if (!header) return null;

  let ts: string | null = null;
  let v1: string | null = null;

  for (const part of header.split(",")) {
    const [rawKey, ...rest] = part.split("=");
    const key = rawKey?.trim();
    const value = rest.join("=").trim();
    if (key === "ts" && value) ts = value;
    if (key === "v1" && value) v1 = value;
  }

  if (!ts || !v1) return null;
  return { ts, v1 };
}

/**
 * Manifesto oficial: `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`
 * O `request-id` é omitido quando o Mercado Pago não envia o header.
 */
export function buildSignatureManifest(
  dataId: string,
  requestId: string | null | undefined,
  ts: string,
): string {
  const parts = [`id:${dataId};`];
  if (requestId) parts.push(`request-id:${requestId};`);
  parts.push(`ts:${ts};`);
  return parts.join("");
}

export function computeSignature(manifest: string, secret: string): string {
  return createHmac("sha256", secret).update(manifest).digest("hex");
}

export function verifyWebhookSignature(params: {
  signatureHeader: string | null | undefined;
  requestId: string | null | undefined;
  dataId: string;
  secret: string;
}): boolean {
  const { signatureHeader, requestId, dataId, secret } = params;
  if (!secret) return false;

  const parsed = parseSignatureHeader(signatureHeader);
  if (!parsed) return false;

  const manifest = buildSignatureManifest(dataId, requestId, parsed.ts);
  const expected = createHmac("sha256", secret).update(manifest).digest();

  let received: Buffer;
  try {
    received = Buffer.from(parsed.v1, "hex");
  } catch {
    return false;
  }

  if (received.length === 0 || received.length !== expected.length) {
    return false;
  }

  return timingSafeEqual(received, expected);
}

export function mapPaymentStatus(
  status: string | null | undefined,
): PaymentOrderStatus {
  switch (status) {
    case "approved":
      return "approved";
    case "in_process":
      return "in_process";
    case "authorized":
      return "authorized";
    case "rejected":
      return "rejected";
    case "cancelled":
      return "cancelled";
    case "refunded":
      return "refunded";
    case "charged_back":
      return "charged_back";
    case "in_mediation":
      return "in_mediation";
    case "pending":
    default:
      return "pending";
  }
}

/**
 * Confere o pagamento consultado na API oficial contra o pedido local.
 * Qualquer divergência impede o crédito (reconciliação manual).
 */
export function validatePaymentAgainstOrder(params: {
  payment: MercadoPagoPayment;
  expectedPaymentId: string;
  order: PaymentOrderForValidation | null;
}): PaymentValidationResult {
  const { payment, expectedPaymentId, order } = params;

  if (payment.id === undefined || payment.id === null) {
    return { ok: false, reason: "pagamento sem identificador" };
  }

  const paymentId = String(payment.id);
  if (paymentId !== expectedPaymentId) {
    return { ok: false, reason: "identificador do pagamento divergente" };
  }

  if (!order) {
    return { ok: false, reason: "pedido não encontrado" };
  }

  if (!payment.external_reference || payment.external_reference !== order.id) {
    return { ok: false, reason: "referência externa divergente" };
  }

  if (payment.currency_id !== "BRL") {
    return { ok: false, reason: "moeda divergente" };
  }

  if (typeof payment.transaction_amount !== "number") {
    return { ok: false, reason: "valor do pagamento ausente" };
  }

  const amountCents = Math.round(payment.transaction_amount * 100);
  if (amountCents !== order.amountBrlCents) {
    return { ok: false, reason: "valor do pagamento divergente" };
  }

  return { ok: true, paymentId };
}

export function buildPaymentIdempotencyKey(paymentId: string | number): string {
  return `mp_payment:${paymentId}`;
}

export async function createMercadoPagoPreference(
  accessToken: string,
  payload: MercadoPagoPreferencePayload,
): Promise<MercadoPagoPreferenceResponse> {
  const response = await fetch(`${MERCADO_PAGO_API_BASE}/checkout/preferences`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    cache: "no-store",
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new MercadoPagoApiError(
      response.status,
      `Mercado Pago recusou a preferência (${response.status}): ${detail.slice(0, 500)}`,
    );
  }

  return (await response.json()) as MercadoPagoPreferenceResponse;
}

export async function fetchMercadoPagoPayment(
  accessToken: string,
  paymentId: string,
): Promise<MercadoPagoPayment> {
  const response = await fetch(
    `${MERCADO_PAGO_API_BASE}/v1/payments/${encodeURIComponent(paymentId)}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    },
  );

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new MercadoPagoApiError(
      response.status,
      `Mercado Pago não retornou o pagamento (${response.status}): ${detail.slice(0, 500)}`,
    );
  }

  return (await response.json()) as MercadoPagoPayment;
}
