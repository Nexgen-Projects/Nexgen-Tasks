import { createHmac, timingSafeEqual } from "node:crypto";

export const LEGAL_CONSENT_INTENT_COOKIE = "nexgen_legal_consent";
export const LEGAL_CONSENT_INTENT_MAX_AGE_SECONDS = 10 * 60;

function getSigningSecret() {
  const secret = process.env.NEXTAUTH_SECRET;

  if (!secret) {
    throw new Error("NEXTAUTH_SECRET não configurado");
  }

  return secret;
}

function sign(expiresAt: number) {
  return createHmac("sha256", getSigningSecret())
    .update(`nexgen-legal-consent:${expiresAt}`)
    .digest("base64url");
}

export function createLegalConsentIntent(now = Date.now()) {
  const expiresAt = now + LEGAL_CONSENT_INTENT_MAX_AGE_SECONDS * 1_000;

  return `${expiresAt}.${sign(expiresAt)}`;
}

export function isLegalConsentIntentValid(value: string | undefined, now = Date.now()) {
  if (!value) return false;

  const [expiresAtValue, signature, ...rest] = value.split(".");
  const expiresAt = Number(expiresAtValue);

  if (
    rest.length > 0 ||
    !Number.isSafeInteger(expiresAt) ||
    expiresAt <= now ||
    !signature
  ) {
    return false;
  }

  const expectedSignature = sign(expiresAt);
  const receivedBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expectedSignature);

  return (
    receivedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(receivedBuffer, expectedBuffer)
  );
}
