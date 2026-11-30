import { NextResponse } from "next/server";
import webpush from "web-push";
import { isAdminModeEnabledForUser } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { getUsuarioId } from "@/lib/usuario";

export const runtime = "nodejs";

function getVapidConfig() {
  const subject = process.env.VAPID_EMAIL
    ? `mailto:${process.env.VAPID_EMAIL}`
    : process.env.VAPID_SUBJECT;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;

  if (!subject || !publicKey || !privateKey) {
    return null;
  }

  return {
    subject,
    publicKey,
    privateKey,
  };
}

export async function POST(req: Request) {
  const userId = await getUsuarioId();

  if (!userId) {
    return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });
  }

  if (!(await isAdminModeEnabledForUser(userId))) {
    return NextResponse.json(
      { error: "Modo Admin necessário" },
      { status: 403 },
    );
  }

  const vapidConfig = getVapidConfig();

  if (!vapidConfig) {
    return NextResponse.json(
      { error: "Variaveis VAPID nao configuradas" },
      { status: 500 },
    );
  }

  const usuario = await prisma.usuario.findUnique({
    where: { id_usuario: userId },
    select: { pushSubscription: true },
  });

  if (!usuario?.pushSubscription) {
    return NextResponse.json(
      { error: "Nenhuma inscricao push encontrada" },
      { status: 404 },
    );
  }

  const rawBody = await req.json().catch(() => null);
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return NextResponse.json(
      { error: "Corpo da requisição inválido" },
      { status: 400 },
    );
  }
  const body = rawBody as Record<string, unknown>;
  const title =
    typeof body.title === "string" && body.title.trim()
      ? body.title.trim().slice(0, 120)
      : "Nexgen Tasks";
  const message =
    typeof body.body === "string" && body.body.trim()
      ? body.body.trim().slice(0, 500)
      : "Notificacao de teste ativada com sucesso.";
  const requestedUrl = typeof body.url === "string" ? body.url : "/dashboard";
  const url =
    requestedUrl.startsWith("/") && !requestedUrl.startsWith("//")
      ? requestedUrl.slice(0, 500)
      : "/dashboard";
  const payload = JSON.stringify({ title, body: message, url });

  webpush.setVapidDetails(
    vapidConfig.subject,
    vapidConfig.publicKey,
    vapidConfig.privateKey,
  );

  try {
    await webpush.sendNotification(JSON.parse(usuario.pushSubscription), payload);
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Nao foi possivel enviar a notificacao",
      },
      { status: 500 },
    );
  }
}
