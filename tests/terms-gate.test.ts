import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fs from "node:fs";
import path from "node:path";
import {
  createLegalConsentIntent,
  isLegalConsentIntentValid,
} from "../src/lib/legal-consent-intent.ts";

function read(relativePath: string) {
  return fs.readFileSync(path.resolve(process.cwd(), relativePath), "utf8");
}

describe("intenção temporária de aceite", () => {
  it("aceita somente o cookie assinado e ainda válido", () => {
    const previousSecret = process.env.NEXTAUTH_SECRET;
    process.env.NEXTAUTH_SECRET = "secret-de-teste";

    try {
      const now = Date.UTC(2026, 11, 1, 12, 0, 0);
      const intent = createLegalConsentIntent(now);

      assert.equal(isLegalConsentIntentValid(intent, now + 1), true);
      assert.equal(isLegalConsentIntentValid(`${intent}alterado`, now + 1), false);
      assert.equal(isLegalConsentIntentValid(intent, now + 10 * 60 * 1_000), false);
    } finally {
      if (previousSecret === undefined) {
        delete process.env.NEXTAUTH_SECRET;
      } else {
        process.env.NEXTAUTH_SECRET = previousSecret;
      }
    }
  });
});

describe("gate de aceite legal", () => {
  it("protege páginas autenticadas e deixa APIs fora do proxy", () => {
    const source = read("proxy.ts");

    assert.match(source, /getToken/);
    assert.match(source, /termsAcceptedAt/);
    assert.match(source, /"\/aceitar-termos"/);
    assert.match(source, /"\/dashboard\/:path\*"/);
    assert.doesNotMatch(source, /"\/api\/:path\*"/);
  });

  it("sincroniza o aceite no JWT durante login e update", () => {
    const source = read("src/lib/auth.ts");

    assert.match(source, /async signIn/);
    assert.match(source, /isLegalConsentIntentValid/);
    assert.match(source, /cookieStore\.delete\(LEGAL_CONSENT_INTENT_COOKIE\)/);
    assert.match(source, /trigger === "update"/);
    assert.match(source, /termsToken\.termsAcceptedAt/);
  });

  it("exige checkbox no login por credenciais e antes do OAuth", () => {
    const source = read("src/app/login/page.tsx");

    assert.match(source, /acceptedTerms/);
    assert.match(source, /prepareLegalConsent/);
    assert.match(source, /acceptedTerms: "true"/);
    assert.match(source, /handleGoogleSignIn/);
    assert.match(source, /disabled=\{loading \|\| !acceptedTerms\}/);
  });

  it("persiste o aceite autenticado e renova a sessão antes de navegar", () => {
    const apiSource = read("src/app/api/legal/accept/route.ts");
    const pageSource = read("src/app/aceitar-termos/page.tsx");

    assert.match(apiSource, /getServerSession/);
    assert.match(apiSource, /TERMS_VERSION/);
    assert.match(apiSource, /termsAcceptedAt: acceptedAt/);
    assert.match(apiSource, /response\.cookies\.delete\(LEGAL_CONSENT_INTENT_COOKIE\)/);
    assert.match(pageSource, /await update\(\)/);
    assert.match(pageSource, /router\.replace\("\/dashboard"\)/);
  });
});
