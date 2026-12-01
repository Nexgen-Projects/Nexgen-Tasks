import { NextResponse } from "next/server";
import {
  createLegalConsentIntent,
  LEGAL_CONSENT_INTENT_COOKIE,
  LEGAL_CONSENT_INTENT_MAX_AGE_SECONDS,
} from "@/lib/legal-consent-intent";

function isSameOrigin(request: Request) {
  const origin = request.headers.get("origin");

  return !origin || origin === new URL(request.url).origin;
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);

  if (body?.acceptedTerms !== true) {
    return NextResponse.json(
      { error: "É necessário aceitar os Termos de Uso e a Política de Privacidade" },
      { status: 400 },
    );
  }

  const response = NextResponse.json({ success: true });
  response.cookies.set({
    name: LEGAL_CONSENT_INTENT_COOKIE,
    value: createLegalConsentIntent(),
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: LEGAL_CONSENT_INTENT_MAX_AGE_SECONDS,
  });

  return response;
}
