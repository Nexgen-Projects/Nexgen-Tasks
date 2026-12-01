import { NextResponse } from "next/server";
import { findCoinPackage } from "@/lib/coin-packages";
import {
  buildBackUrls,
  buildPreferencePayload,
  createMercadoPagoPreference,
  isMercadoPagoSandboxToken,
  resolveAppBaseUrl,
  selectCheckoutUrl,
} from "@/lib/mercadopago";
import { prisma } from "@/lib/prisma";
import { getUsuarioId } from "@/lib/usuario";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * POST /api/checkout/mercadopago
 *
 * Cria um `payment_order` pendente (snapshot de moedas/valor) e a preferência
 * do Checkout Pro. O token é lido em runtime: o build funciona sem ele.
 */
export async function POST(req: Request) {
  try {
    const userId = await getUsuarioId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Corpo da requisição inválido" },
        { status: 400 },
      );
    }

    const pkg = findCoinPackage((body as { packageId?: unknown }).packageId);
    if (!pkg) {
      return NextResponse.json(
        { error: "Pacote de moedas inválido" },
        { status: 400 },
      );
    }

    const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
    if (!accessToken) {
      return NextResponse.json(
        { error: "Pagamento indisponível no momento" },
        { status: 503 },
      );
    }

    const usuario = await prisma.usuario.findUnique({
      where: { id_usuario: userId },
      select: { email: true },
    });

    if (!usuario) {
      return NextResponse.json(
        { error: "Usuário não encontrado" },
        { status: 404 },
      );
    }

    const order = await prisma.paymentOrder.create({
      data: {
        userId,
        packageId: pkg.id,
        coinsAmount: pkg.coins,
        amountBrlCents: pkg.priceBrlCents,
        status: "pending",
      },
      select: { id: true },
    });

    const baseUrl = resolveAppBaseUrl({
      NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
      VERCEL_URL: process.env.VERCEL_URL,
      NEXTAUTH_URL: process.env.NEXTAUTH_URL,
    });

    const payload = buildPreferencePayload({
      orderId: order.id,
      packageId: pkg.id,
      packageName: pkg.name,
      coinsAmount: pkg.coins,
      amountBrlCents: pkg.priceBrlCents,
      payerEmail: usuario.email,
      notificationUrl: `${baseUrl}/api/webhooks/mercadopago`,
      backUrls: buildBackUrls(baseUrl),
    });

    let preference;
    try {
      preference = await createMercadoPagoPreference(accessToken, payload);
    } catch (error) {
      await prisma.paymentOrder
        .update({ where: { id: order.id }, data: { status: "failed" } })
        .catch(() => undefined);
      console.error("[checkout/mercadopago] falha ao criar preferência", error);
      return NextResponse.json(
        { error: "Não foi possível iniciar o pagamento" },
        { status: 502 },
      );
    }

    const isSandbox = isMercadoPagoSandboxToken(accessToken);
    const initPoint = selectCheckoutUrl(preference, isSandbox);

    if (!initPoint) {
      await prisma.paymentOrder
        .update({ where: { id: order.id }, data: { status: "failed" } })
        .catch(() => undefined);
      console.error(
        "[checkout/mercadopago] preferência sem link de checkout",
        preference,
      );
      return NextResponse.json(
        { error: "Não foi possível iniciar o pagamento" },
        { status: 502 },
      );
    }

    if (preference.id) {
      await prisma.paymentOrder.update({
        where: { id: order.id },
        data: { mpPreferenceId: preference.id },
      });
    }

    return NextResponse.json({
      initPoint,
      orderId: order.id,
      sandbox: isSandbox,
    });
  } catch (error) {
    console.error("[checkout/mercadopago] erro inesperado", error);
    return NextResponse.json(
      { error: "Não foi possível iniciar o pagamento" },
      { status: 500 },
    );
  }
}
