import { cookies } from "next/headers";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import {
  isLegalConsentIntentValid,
  LEGAL_CONSENT_INTENT_COOKIE,
} from "@/lib/legal-consent-intent";
import { TERMS_VERSION } from "@/lib/legal";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);

  if (!session?.user?.email) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const cookieStore = await cookies();
  const hasValidIntent = isLegalConsentIntentValid(
    cookieStore.get(LEGAL_CONSENT_INTENT_COOKIE)?.value,
  );
  const existingUsuario = await prisma.usuario.findUnique({
    where: { email: session.user.email },
    select: { termsAcceptedAt: true },
  });

  // Uma sessão JWT antiga pode não carregar o campo ainda, embora o banco já
  // tenha o aceite. A resposta idempotente permite que a página renove o JWT.
  if (existingUsuario?.termsAcceptedAt) {
    const response = NextResponse.json({
      success: true,
      usuario: {
        termsAcceptedAt: existingUsuario.termsAcceptedAt,
        termsVersion: TERMS_VERSION,
      },
    });
    response.cookies.delete(LEGAL_CONSENT_INTENT_COOKIE);
    return response;
  }

  if (body?.acceptedTerms !== true && !hasValidIntent) {
    return NextResponse.json(
      { error: "É necessário confirmar o aceite dos documentos legais" },
      { status: 400 },
    );
  }

  const acceptedAt = new Date();
  const authUser = await prisma.user.findUnique({
    where: { email: session.user.email },
    select: { role: true },
  });
  const usuario = await prisma.usuario.upsert({
    where: { email: session.user.email },
    update: {
      termsAcceptedAt: acceptedAt,
      termsVersion: TERMS_VERSION,
    },
    create: {
      email: session.user.email,
      name: session.user.name ?? null,
      role: authUser?.role ?? "USER_DEFAULT",
      termsAcceptedAt: acceptedAt,
      termsVersion: TERMS_VERSION,
    },
    select: { termsAcceptedAt: true, termsVersion: true },
  });

  const response = NextResponse.json({ success: true, usuario });
  response.cookies.delete(LEGAL_CONSENT_INTENT_COOKIE);

  return response;
}
