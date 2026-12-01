import { NextResponse } from "next/server";
import { creditCoinsInTxWithResult, isValidUuid } from "@/lib/coins";
import {
  buildPaymentIdempotencyKey,
  fetchMercadoPagoPayment,
  mapPaymentStatus,
  validatePaymentAgainstOrder,
  verifyWebhookSignature,
} from "@/lib/mercadopago";
import { prisma } from "@/lib/prisma";
import { INTERACTIVE_TRANSACTION_OPTIONS } from "@/lib/prisma-transaction";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

type WebhookBody = {
  type?: unknown;
  topic?: unknown;
  action?: unknown;
  data?: { id?: unknown } | null;
};

function isUniqueConstraintError(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: unknown }).code === "P2002",
  );
}

/** Health check simples; não toca no banco. */
export async function GET() {
  return NextResponse.json({ ok: true });
}

/**
 * POST /api/webhooks/mercadopago
 *
 * 1. Só processa notificações de pagamento.
 * 2. Valida `x-signature` (HMAC-SHA256) quando o secret está configurado.
 * 3. Consulta `GET /v1/payments/{id}` — nunca confia no payload.
 * 4. Credita apenas `approved`, com idempotência dupla:
 *    `payment_order.credited_at IS NULL` e `coin_transaction.idempotency_key`.
 */
export async function POST(req: Request) {
  try {
    const url = new URL(req.url);
    const body = (await req.json().catch(() => null)) as WebhookBody | null;

    const type =
      url.searchParams.get("type") ??
      url.searchParams.get("topic") ??
      (typeof body?.type === "string" ? body.type : null) ??
      (typeof body?.topic === "string" ? body.topic : null);

    const rawDataId =
      url.searchParams.get("data.id") ??
      url.searchParams.get("id") ??
      body?.data?.id;

    if (type !== "payment" && type !== "payments") {
      return NextResponse.json({ ok: true, ignored: true });
    }

    if (rawDataId === undefined || rawDataId === null || rawDataId === "") {
      return NextResponse.json(
        { error: "Notificação sem identificador de pagamento" },
        { status: 400 },
      );
    }

    const paymentId = String(rawDataId);
    const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET?.trim();

    if (secret) {
      const valid = verifyWebhookSignature({
        signatureHeader: req.headers.get("x-signature"),
        requestId: req.headers.get("x-request-id"),
        dataId: paymentId,
        secret,
      });

      if (!valid) {
        console.warn("[webhooks/mercadopago] assinatura inválida", paymentId);
        return NextResponse.json({ error: "Assinatura inválida" }, { status: 401 });
      }
    } else {
      console.warn(
        "[webhooks/mercadopago] MERCADOPAGO_WEBHOOK_SECRET ausente; validando apenas pela API oficial",
      );
    }

    const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
    if (!accessToken) {
      return NextResponse.json(
        { error: "Pagamento indisponível no momento" },
        { status: 503 },
      );
    }

    let payment;
    try {
      payment = await fetchMercadoPagoPayment(accessToken, paymentId);
    } catch (error) {
      console.error(
        "[webhooks/mercadopago] falha ao consultar o pagamento",
        paymentId,
        error,
      );
      return NextResponse.json(
        { error: "Falha ao consultar o pagamento" },
        { status: 502 },
      );
    }

    const externalReference =
      typeof payment.external_reference === "string"
        ? payment.external_reference
        : null;

    if (!externalReference || !isValidUuid(externalReference)) {
      console.warn(
        "[webhooks/mercadopago] referência externa ausente ou inválida",
        paymentId,
      );
      return NextResponse.json({ ok: true, ignored: true });
    }

    const order = await prisma.paymentOrder.findUnique({
      where: { id: externalReference },
      select: {
        id: true,
        userId: true,
        packageId: true,
        coinsAmount: true,
        amountBrlCents: true,
        creditedAt: true,
      },
    });

    const validation = validatePaymentAgainstOrder({
      payment,
      expectedPaymentId: paymentId,
      order,
    });

    if (!validation.ok || !order) {
      console.warn(
        "[webhooks/mercadopago] pagamento divergente do pedido",
        paymentId,
        validation.ok ? "pedido ausente" : validation.reason,
      );
      return NextResponse.json({ ok: true, ignored: true });
    }

    const status = mapPaymentStatus(payment.status);

    if (status !== "approved") {
      try {
        await prisma.paymentOrder.updateMany({
          where: { id: order.id },
          data: { status, mpPaymentId: paymentId },
        });
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          return NextResponse.json({ ok: true, alreadyProcessed: true });
        }
        throw error;
      }

      return NextResponse.json({ ok: true, status });
    }

    try {
      const result = await prisma.$transaction(async (tx) => {
        // Update condicional: só "ganha" quem encontrar credited_at NULL.
        // O cast ::uuid evita o erro uuid = text no PostgreSQL.
        const claimed = await tx.$executeRaw`
          UPDATE "payment_order"
          SET "status" = 'approved',
              "mp_payment_id" = ${paymentId},
              "credited_at" = NOW(),
              "updated_at" = NOW()
          WHERE "id" = ${order.id}::uuid
            AND "credited_at" IS NULL
        `;

        if (Number(claimed) === 0) {
          return { alreadyCredited: true, credited: false };
        }

        const credit = await creditCoinsInTxWithResult(
          tx,
          order.userId,
          order.coinsAmount,
          "pack_purchase",
          buildPaymentIdempotencyKey(paymentId),
          {
            referenceType: "payment_order",
            referenceId: order.id,
            description: `Compra de pacote ${order.packageId}`,
          },
        );

        return { credited: credit.applied, balance: credit.balance };
      }, INTERACTIVE_TRANSACTION_OPTIONS);

      return NextResponse.json({ ok: true, status, ...result });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        // Outro pedido já registrou este pagamento; não é erro transitório.
        return NextResponse.json({ ok: true, alreadyProcessed: true });
      }
      throw error;
    }
  } catch (error) {
    console.error("[webhooks/mercadopago] erro inesperado", error);
    return NextResponse.json(
      { error: "Erro ao processar a notificação" },
      { status: 500 },
    );
  }
}
