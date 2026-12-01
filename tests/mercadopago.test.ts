/**
 * tests/mercadopago.test.ts
 *
 * Trava o catálogo de pacotes de moedas, os helpers do Mercado Pago (payload da
 * preferência, assinatura do webhook, status e idempotência) e as garantias das
 * rotas de checkout/webhook. Regras puras, sem rede e sem banco.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  COIN_PACKAGES,
  findCoinPackage,
  formatBrlCents,
} from "../src/lib/coin-packages.ts";
import {
  buildBackUrls,
  buildPaymentIdempotencyKey,
  buildPreferencePayload,
  buildSignatureManifest,
  computeSignature,
  isMercadoPagoSandboxToken,
  mapPaymentStatus,
  parseSignatureHeader,
  resolveAppBaseUrl,
  selectCheckoutUrl,
  validatePaymentAgainstOrder,
  verifyWebhookSignature,
} from "../src/lib/mercadopago.ts";
import {
  buildPaymentNoticeKey,
  isPaymentNoticeDismissed,
  parsePaymentReturnStatus,
} from "../src/lib/payment-return.ts";

function read(relativePath: string) {
  return fs.readFileSync(path.resolve(process.cwd(), relativePath), "utf8");
}

describe("catálogo de pacotes de moedas", () => {
  it("tem ids únicos e valores positivos em centavos", () => {
    const ids = new Set<string>();
    for (const pkg of COIN_PACKAGES) {
      assert.match(pkg.id, /^[a-z][a-z0-9-]*$/);
      assert.equal(ids.has(pkg.id), false, `id duplicado: ${pkg.id}`);
      ids.add(pkg.id);
      assert.ok(Number.isInteger(pkg.coins) && pkg.coins > 0);
      assert.ok(
        Number.isInteger(pkg.priceBrlCents) && pkg.priceBrlCents > 0,
      );
      assert.ok(pkg.name.trim().length > 0);
    }
  });

  it("expõe os quatro pacotes aprovados", () => {
    assert.deepEqual(
      COIN_PACKAGES.map((pkg) => [pkg.id, pkg.coins, pkg.priceBrlCents]),
      [
        ["starter", 500, 990],
        ["popular", 1200, 1990],
        ["pro", 3000, 4490],
        ["mega", 7000, 8990],
      ],
    );
  });

  it("findCoinPackage aceita apenas ids conhecidos", () => {
    assert.equal(findCoinPackage("popular")?.coins, 1200);
    assert.equal(findCoinPackage("starter")?.name, "Iniciante");
    assert.equal(findCoinPackage("inexistente"), null);
    assert.equal(findCoinPackage(undefined), null);
    assert.equal(findCoinPackage(1200), null);
    assert.equal(findCoinPackage(null), null);
  });

  it("formata centavos em reais no padrão brasileiro", () => {
    assert.equal(formatBrlCents(990), "R$ 9,90");
    assert.equal(formatBrlCents(1990), "R$ 19,90");
    assert.equal(formatBrlCents(8990), "R$ 89,90");
    assert.equal(formatBrlCents(100000), "R$ 1.000,00");
    assert.equal(formatBrlCents(0), "R$ 0,00");
  });

  it("não usa emojis como ícone no catálogo", () => {
    const source = read("src/lib/coin-packages.ts");
    assert.doesNotMatch(
      source,
      /[\p{Emoji_Presentation}\p{Extended_Pictographic}]/u,
    );
    assert.match(source, /lucide-react/);
  });
});

describe("URL base e back_urls", () => {
  it("respeita a ordem de fallback", () => {
    assert.equal(
      resolveAppBaseUrl({
        NEXT_PUBLIC_APP_URL: "https://app.example.com/",
        VERCEL_URL: "preview.vercel.app",
        NEXTAUTH_URL: "https://auth.example.com",
      }),
      "https://app.example.com",
    );
    assert.equal(
      resolveAppBaseUrl({ VERCEL_URL: "preview.vercel.app" }),
      "https://preview.vercel.app",
    );
    assert.equal(
      resolveAppBaseUrl({ NEXTAUTH_URL: "https://auth.example.com/" }),
      "https://auth.example.com",
    );
    assert.equal(resolveAppBaseUrl({}), "http://localhost:3000");
  });

  it("monta as três URLs de retorno da Loja", () => {
    assert.deepEqual(buildBackUrls("https://app.example.com/"), {
      success: "https://app.example.com/loja?payment=success",
      pending: "https://app.example.com/loja?payment=pending",
      failure: "https://app.example.com/loja?payment=failure",
    });
  });
});

describe("payload da preferência", () => {
  const baseInput = {
    orderId: "7f2b8f0e-6a2c-4b9e-9c1a-1d2e3f4a5b6c",
    packageId: "popular",
    packageName: "Popular",
    coinsAmount: 1200,
    amountBrlCents: 1990,
    payerEmail: "usuario@example.com",
    notificationUrl: "https://app.example.com/api/webhooks/mercadopago",
    backUrls: {
      success: "https://app.example.com/loja?payment=success",
      pending: "https://app.example.com/loja?payment=pending",
      failure: "https://app.example.com/loja?payment=failure",
    },
  };

  it("converte centavos em reais e envia os campos obrigatórios", () => {
    const payload = buildPreferencePayload(baseInput);

    assert.equal(payload.items.length, 1);
    assert.equal(payload.items[0].id, "popular");
    assert.equal(payload.items[0].currency_id, "BRL");
    assert.equal(payload.items[0].unit_price, 19.9);
    assert.equal(payload.items[0].quantity, 1);
    assert.match(payload.items[0].title, /1.200|1200/);
    assert.equal(payload.payer.email, "usuario@example.com");
    assert.equal(payload.external_reference, baseInput.orderId);
    assert.equal(
      payload.notification_url,
      "https://app.example.com/api/webhooks/mercadopago",
    );
    assert.deepEqual(payload.back_urls, baseInput.backUrls);
    assert.equal(payload.metadata.order_id, baseInput.orderId);
    assert.equal(payload.metadata.package_id, "popular");
    assert.equal(payload.metadata.coins_amount, 1200);
  });

  it("trava o parcelamento em 1x", () => {
    const payload = buildPreferencePayload(baseInput);
    assert.equal(payload.payment_methods.installments, 1);
  });

  it("só envia auto_return quando a URL de sucesso é HTTPS", () => {
    const https = buildPreferencePayload(baseInput);
    assert.equal(https.auto_return, "approved");

    const http = buildPreferencePayload({
      ...baseInput,
      backUrls: {
        success: "http://localhost:3000/loja?payment=success",
        pending: "http://localhost:3000/loja?payment=pending",
        failure: "http://localhost:3000/loja?payment=failure",
      },
    });
    assert.equal(http.auto_return, undefined);
  });
});

describe("link de checkout", () => {
  it("usa sandbox_init_point para token TEST- com fallback para init_point", () => {
    assert.equal(isMercadoPagoSandboxToken("TEST-123"), true);
    assert.equal(isMercadoPagoSandboxToken("APP_USR-123"), false);

    assert.equal(
      selectCheckoutUrl(
        {
          init_point: "https://mp.com/prod",
          sandbox_init_point: "https://sandbox.mercadopago.com/checkout",
        },
        true,
      ),
      "https://sandbox.mercadopago.com/checkout",
    );

    assert.equal(
      selectCheckoutUrl({ init_point: "https://mp.com/prod" }, true),
      "https://mp.com/prod",
    );

    assert.equal(
      selectCheckoutUrl(
        {
          init_point: "https://mp.com/prod",
          sandbox_init_point: "https://sandbox.mercadopago.com/checkout",
        },
        false,
      ),
      "https://mp.com/prod",
    );
  });

  it("rejeita links ausentes ou inválidos", () => {
    assert.equal(selectCheckoutUrl({}, true), null);
    assert.equal(selectCheckoutUrl({ init_point: "ftp://x" }, false), null);
    assert.equal(selectCheckoutUrl({ init_point: "   " }, false), null);
  });
});

describe("assinatura do webhook", () => {
  const manifest = "id:123456;request-id:req-abc;ts:1704908010;";
  const secret = "test-secret";
  const validSignature =
    "4418bae876fa529821f21d42ab1efbe444d6746c1cf412835cacdc9d411d50c8";

  it("monta o manifesto oficial", () => {
    assert.equal(buildSignatureManifest("123456", "req-abc", "1704908010"), manifest);
    assert.equal(
      buildSignatureManifest("123456", null, "1704908010"),
      "id:123456;ts:1704908010;",
    );
  });

  it("calcula HMAC-SHA256 em hexadecimal", () => {
    assert.equal(computeSignature(manifest, secret), validSignature);
  });

  it("lê o header ts=...,v1=...", () => {
    assert.deepEqual(
      parseSignatureHeader(`ts=1704908010,v1=${validSignature}`),
      { ts: "1704908010", v1: validSignature },
    );
    assert.equal(parseSignatureHeader("ts=1"), null);
    assert.equal(parseSignatureHeader(null), null);
  });

  it("aceita assinatura válida e recusa inválida", () => {
    const base = {
      requestId: "req-abc",
      dataId: "123456",
      secret,
    };

    assert.equal(
      verifyWebhookSignature({
        ...base,
        signatureHeader: `ts=1704908010,v1=${validSignature}`,
      }),
      true,
    );

    assert.equal(
      verifyWebhookSignature({
        ...base,
        signatureHeader: `ts=1704908010,v1=${"0".repeat(64)}`,
      }),
      false,
    );

    assert.equal(
      verifyWebhookSignature({ ...base, signatureHeader: null }),
      false,
    );

    assert.equal(
      verifyWebhookSignature({
        ...base,
        signatureHeader: `ts=1704908010,v1=${validSignature}`,
        secret: "outro-secret",
      }),
      false,
    );

    assert.equal(
      verifyWebhookSignature({
        ...base,
        signatureHeader: `ts=1704908010,v1=${validSignature}`,
        secret: "",
      }),
      false,
    );
  });

  it("recusa assinatura de outro request-id", () => {
    assert.equal(
      verifyWebhookSignature({
        signatureHeader: `ts=1704908010,v1=${validSignature}`,
        requestId: "outro-request",
        dataId: "123456",
        secret,
      }),
      false,
    );
  });
});

describe("status e validação do pagamento", () => {
  it("mapeia os status conhecidos do Mercado Pago", () => {
    assert.equal(mapPaymentStatus("approved"), "approved");
    assert.equal(mapPaymentStatus("pending"), "pending");
    assert.equal(mapPaymentStatus("in_process"), "in_process");
    assert.equal(mapPaymentStatus("authorized"), "authorized");
    assert.equal(mapPaymentStatus("rejected"), "rejected");
    assert.equal(mapPaymentStatus("cancelled"), "cancelled");
    assert.equal(mapPaymentStatus("refunded"), "refunded");
    assert.equal(mapPaymentStatus("charged_back"), "charged_back");
    assert.equal(mapPaymentStatus("in_mediation"), "in_mediation");
    assert.equal(mapPaymentStatus("desconhecido"), "pending");
    assert.equal(mapPaymentStatus(null), "pending");
  });

  const order = {
    id: "7f2b8f0e-6a2c-4b9e-9c1a-1d2e3f4a5b6c",
    amountBrlCents: 1990,
  };

  const payment = {
    id: 123456,
    status: "approved",
    external_reference: order.id,
    currency_id: "BRL",
    transaction_amount: 19.9,
  };

  it("aceita pagamento que casa com o pedido", () => {
    assert.deepEqual(
      validatePaymentAgainstOrder({
        payment,
        expectedPaymentId: "123456",
        order,
      }),
      { ok: true, paymentId: "123456" },
    );
  });

  it("recusa id, referência, moeda e valor divergentes", () => {
    assert.equal(
      validatePaymentAgainstOrder({
        payment,
        expectedPaymentId: "999",
        order,
      }).ok,
      false,
    );

    assert.equal(
      validatePaymentAgainstOrder({
        payment: { ...payment, external_reference: "outro" },
        expectedPaymentId: "123456",
        order,
      }).ok,
      false,
    );

    assert.equal(
      validatePaymentAgainstOrder({
        payment: { ...payment, currency_id: "USD" },
        expectedPaymentId: "123456",
        order,
      }).ok,
      false,
    );

    assert.equal(
      validatePaymentAgainstOrder({
        payment: { ...payment, transaction_amount: 19.91 },
        expectedPaymentId: "123456",
        order,
      }).ok,
      false,
    );

    assert.equal(
      validatePaymentAgainstOrder({
        payment,
        expectedPaymentId: "123456",
        order: null,
      }).ok,
      false,
    );
  });

  it("gera a chave determinística do ledger", () => {
    assert.equal(buildPaymentIdempotencyKey("123456"), "mp_payment:123456");
    assert.equal(buildPaymentIdempotencyKey(987), "mp_payment:987");
  });
});

describe("garantias das rotas", () => {
  it("checkout lê o token em runtime e cria o pedido com snapshot", () => {
    const source = read("src/app/api/checkout/mercadopago/route.ts");
    assert.match(source, /process\.env\.MERCADOPAGO_ACCESS_TOKEN/);
    assert.match(source, /findCoinPackage/);
    assert.match(source, /prisma\.paymentOrder\.create/);
    assert.match(source, /coinsAmount: pkg\.coins/);
    assert.match(source, /amountBrlCents: pkg\.priceBrlCents/);
    assert.match(source, /selectCheckoutUrl/);
    assert.match(source, /getUsuarioId/);
    assert.match(source, /status: 503/);
  });

  it("checkout usa o fallback sandbox_init_point || init_point", () => {
    const source = read("src/lib/mercadopago.ts");
    assert.match(
      source,
      /\(isSandbox && preference\.sandbox_init_point\) \|\| preference\.init_point/,
    );
    assert.match(source, /\^https\?:/);
  });

  it("webhook consulta a API oficial, valida assinatura e não confia no payload", () => {
    const route = read("src/app/api/webhooks/mercadopago/route.ts");
    const lib = read("src/lib/mercadopago.ts");
    const combined = `${route}\n${lib}`;

    assert.match(route, /export const runtime = "nodejs"/);
    assert.match(combined, /\/v1\/payments\//);
    assert.match(combined, /x-signature/);
    assert.match(combined, /timingSafeEqual/);
    assert.match(route, /fetchMercadoPagoPayment/);
    assert.match(route, /verifyWebhookSignature/);
    assert.match(route, /validatePaymentAgainstOrder/);
    assert.match(route, /status !== "approved"/);
    assert.match(route, /INTERACTIVE_TRANSACTION_OPTIONS/);
    assert.match(route, /creditCoinsInTxWithResult/);
    assert.match(route, /"pack_purchase"/);
    assert.match(route, /"credited_at" IS NULL/);
    assert.match(route, /::uuid/);
    assert.match(combined, /mp_payment:/);
    assert.match(route, /prisma\.\$transaction/);
  });

  it("webhook responde 200 para casos já processados e ignora outros tipos", () => {
    const route = read("src/app/api/webhooks/mercadopago/route.ts");
    assert.match(route, /ignored: true/);
    assert.match(route, /alreadyCredited/);
    assert.match(route, /alreadyProcessed/);
    assert.match(route, /status: 401/);
    assert.match(route, /status: 502/);
    assert.match(route, /status: 503/);
  });

  it("Loja exibe os pacotes, aviso legal e trava de duplo clique", () => {
    const page = read("src/app/loja/page.tsx");
    const notice = read(
      "src/app/loja/_components/PaymentReturnNotice.tsx",
    );

    assert.match(page, /COIN_PACKAGES/);
    assert.match(page, /formatBrlCents/);
    assert.match(page, /handleBuyPackage/);
    assert.match(page, /checkoutPackage/);
    assert.match(page, /setCheckoutPackage/);
    assert.match(page, /window\.location\.assign/);
    assert.match(page, /\/api\/checkout\/mercadopago/);
    assert.match(page, /href="\/termos"/);
    assert.match(page, /href="\/privacidade"/);
    assert.match(page, /Suspense/);
    assert.match(page, /PaymentReturnNotice/);

    assert.match(notice, /useSearchParams/);
    assert.match(notice, /role="status"/);
    assert.match(notice, /aria-live="polite"/);
    assert.match(notice, /parsePaymentReturnStatus/);
    assert.match(notice, /PaymentReturnNotice/);
  });

  it("schema e migration declaram payment_order", () => {
    const schema = read("prisma/schema.prisma");
    const sql = read("prisma/migrations/20261202_add_payment_order.sql");

    assert.match(schema, /model PaymentOrder/);
    assert.match(schema, /@@map\("payment_order"\)/);
    assert.match(schema, /mpPaymentId\s+String\?\s+@unique/);

    assert.match(sql, /CREATE TABLE IF NOT EXISTS "payment_order"/);
    assert.match(sql, /CREATE UNIQUE INDEX IF NOT EXISTS "payment_order_mp_payment_id_key"/);
    assert.match(sql, /ON DELETE CASCADE/);
    assert.match(sql, /CHECK \("coins_amount" > 0\)/);
    assert.doesNotMatch(sql, /^\s*(DELETE|UPDATE|INSERT)\b/im);
  });
});

describe("aviso de retorno do pagamento", () => {
  it("reconhece apenas os status esperados", () => {
    assert.equal(parsePaymentReturnStatus("success"), "success");
    assert.equal(parsePaymentReturnStatus("pending"), "pending");
    assert.equal(parsePaymentReturnStatus("failure"), "failure");
    assert.equal(parsePaymentReturnStatus("approved"), null);
    assert.equal(parsePaymentReturnStatus(""), null);
    assert.equal(parsePaymentReturnStatus(null), null);
    assert.equal(parsePaymentReturnStatus(undefined), null);
  });

  it("normaliza a chave do retorno e ignora a ordem dos params", () => {
    const key = buildPaymentNoticeKey(
      "payment=success&collection_id=123&payment_id=456&status=approved",
    );

    assert.equal(
      key,
      buildPaymentNoticeKey(
        "status=approved&payment_id=456&collection_id=123&payment=success",
      ),
    );
    assert.match(key, /collection_id=123/);
    assert.match(key, /payment_id=456/);
    assert.equal(buildPaymentNoticeKey(""), "");
    assert.equal(buildPaymentNoticeKey("?"), "");
  });

  it("uma nova compra (params diferentes) volta a mostrar o aviso", () => {
    const first = buildPaymentNoticeKey(
      "payment=success&collection_id=111&payment_id=222",
    );
    const second = buildPaymentNoticeKey(
      "payment=success&collection_id=333&payment_id=444",
    );

    // Usuário dispensou o primeiro retorno.
    assert.equal(isPaymentNoticeDismissed(first, first), true);
    // O segundo retorno tem chave diferente e não herda o "dispensado".
    assert.equal(isPaymentNoticeDismissed(second, first), false);
    assert.equal(isPaymentNoticeDismissed(first, null), false);
    assert.equal(isPaymentNoticeDismissed("", ""), false);
  });

  it("fecha o banner no mesmo render e limpa a URL sem navegação", () => {
    const source = read(
      "src/app/loja/_components/PaymentReturnNotice.tsx",
    );

    assert.match(source, /useState<string \| null>\(null\)/);
    assert.match(source, /setDismissedKey\(noticeKey\)/);
    assert.match(source, /if \(!status \|\| dismissed\) return null/);
    assert.match(
      source,
      /window\.history\.replaceState\(null, "", "\/loja"\)/,
    );
    assert.doesNotMatch(source, /router\.replace\(/);
    assert.doesNotMatch(source, /useRouter/);
  });

  it("reseta o estado quando os parâmetros mudam", () => {
    const source = read(
      "src/app/loja/_components/PaymentReturnNotice.tsx",
    );

    // O estado é a chave dispensada: um novo retorno (chave diferente) não
    // herda o "dispensado", sem precisar de efeito de reset.
    assert.match(
      source,
      /const dismissed = isPaymentNoticeDismissed\(noticeKey, dismissedKey\)/,
    );
    assert.doesNotMatch(source, /setDismissedKey\(null\)/);
    assert.doesNotMatch(
      source,
      /useEffect\(\(\) => \{\s*setDismissedKey/,
    );
  });

  it("botão de fechar tem type, aria-label e área de toque", () => {
    const source = read(
      "src/app/loja/_components/PaymentReturnNotice.tsx",
    );

    assert.match(source, /type="button"/);
    assert.match(source, /onClick=\{handleDismiss\}/);
    assert.match(source, /aria-label="Dispensar aviso de pagamento"/);
    assert.match(source, /min-h-\[36px\]/);
    assert.match(source, /min-w-\[36px\]/);
  });
});
