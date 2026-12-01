import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  LEGAL_CONTACT_EMAIL,
  LEGAL_DOCUMENTS,
  LEGAL_LAST_UPDATED,
  LEGAL_LAST_UPDATED_LABEL,
  LEGAL_SERVICE_NAME,
  PRIVACY_VERSION,
  TERMS_VERSION,
  getLegalDocument,
} from "../src/lib/legal.ts";

function read(relativePath: string) {
  return fs.readFileSync(path.resolve(process.cwd(), relativePath), "utf8");
}

describe("constantes dos documentos legais", () => {
  it("expõe versões, data e contato prontos para produção", () => {
    assert.match(TERMS_VERSION, /^\d+\.\d+$/);
    assert.match(PRIVACY_VERSION, /^\d+\.\d+$/);
    assert.equal(TERMS_VERSION, "1.1");
    assert.equal(PRIVACY_VERSION, "1.1");
    assert.equal(LEGAL_LAST_UPDATED, "2026-11-30");
    assert.ok(LEGAL_LAST_UPDATED_LABEL.length > 0);
    assert.equal(LEGAL_SERVICE_NAME, "Nexgen Tasks");
    assert.match(LEGAL_CONTACT_EMAIL, /^[^@\s]+@[^@\s]+\.[^@\s]+$/);
  });

  it("não deixa placeholders visíveis na fonte legal", () => {
    const source = read("src/lib/legal.ts");
    assert.doesNotMatch(source, /\[[A-ZÀ-Ü][^\]]*\]/);
    assert.doesNotMatch(source, /INSERIR|TODO|FIXME|placeholder|CNPJ/i);
  });

  it("lista os dois documentos com links canônicos", () => {
    assert.deepEqual(
      LEGAL_DOCUMENTS.map((doc) => doc.href),
      ["/termos", "/privacidade"],
    );
    assert.equal(getLegalDocument("termos").version, TERMS_VERSION);
    assert.equal(getLegalDocument("privacidade").version, PRIVACY_VERSION);
    assert.throws(() => getLegalDocument("inexistente" as never));
  });
});

describe("páginas públicas de conformidade", () => {
  const pages = ["src/app/termos/page.tsx", "src/app/privacidade/page.tsx"];

  for (const page of pages) {
    it(`${page} não depende de sessão e não escreve no banco`, () => {
      const source = read(page);
      assert.doesNotMatch(
        source,
        /getServerSession|getUsuarioId|getOrCreateUsuario/,
      );
      assert.doesNotMatch(source, /redirect\(/);
      assert.doesNotMatch(source, /prisma\./);
      assert.match(source, /LegalPageShell/);
    });
  }

  it("layouts são indexáveis e não marcam noindex", () => {
    for (const layout of [
      "src/app/termos/layout.tsx",
      "src/app/privacidade/layout.tsx",
    ]) {
      const source = read(layout);
      assert.doesNotMatch(source, /noindex/);
      assert.match(source, /export const metadata/);
    }
  });

  it("o alias /sobre redireciona para /about", () => {
    const source = read("src/app/sobre/page.tsx");
    assert.match(source, /redirect\("\/about"\)/);
  });

  it("o sitemap inclui as duas rotas públicas", () => {
    const source = read("src/app/sitemap.ts");
    assert.match(source, /\/termos/);
    assert.match(source, /\/privacidade/);
  });
});

describe("conteúdo mínimo de conformidade", () => {
  it("Termos cobrem moedas virtuais, não resgatáveis e disponibilidade", () => {
    const source = read("src/app/termos/page.tsx");
    assert.match(source, /moedas internas/i);
    assert.match(source, /exclusivamente virtual/i);
    assert.match(source, /não são resgatáveis/i);
    assert.match(source, /não são transferíveis/i);
    assert.match(source, /disponibilidade/i);
  });

  it("Privacidade cobre LGPD, Google, direitos e exclusão de conta", () => {
    const source = read("src/app/privacidade/page.tsx");
    assert.match(source, /LGPD/);
    assert.match(source, /Google OAuth/);
    assert.match(source, /direitos do titular/i);
    assert.match(source, /Zona de Perigo/);
    assert.match(source, /exclusão/i);
  });

  it("documentos 1.1 cobrem pagamentos com dinheiro real e Mercado Pago", () => {
    const terms = read("src/app/termos/page.tsx");
    assert.match(terms, /Mercado Pago/);
    assert.match(terms, /reembolso/i);
    assert.match(terms, /1x/);
    assert.match(terms, /Código de Defesa do Consumidor/);
    assert.match(terms, /chargeback/i);

    const privacy = read("src/app/privacidade/page.tsx");
    assert.match(privacy, /6\. Pagamentos/);
    assert.match(privacy, /Mercado Pago/);
    assert.match(privacy, /Não armazenamos/);
    assert.match(privacy, /dados de cartão/i);
  });

  it("registra as variáveis do Mercado Pago no .env.example", () => {
    const env = read(".env.example");
    assert.match(env, /MERCADOPAGO_ACCESS_TOKEN/);
    assert.match(env, /MERCADOPAGO_WEBHOOK_SECRET/);
    assert.match(env, /NEXT_PUBLIC_APP_URL/);
    assert.doesNotMatch(env, /APP_USR-[A-Za-z0-9]/);
  });

  it("páginas legais usam apenas tokens de tema, sem cores fixas", () => {
    const sources = [
      "src/app/termos/page.tsx",
      "src/app/privacidade/page.tsx",
      "src/components/legal/LegalPageShell.tsx",
    ]
      .map(read)
      .join("\n");

    assert.doesNotMatch(sources, /#[0-9a-f]{3,8}\b/i);
    assert.doesNotMatch(sources, /text-white|bg-white|bg-black/);
    assert.match(sources, /var\(--text\)/);
    assert.match(sources, /var\(--subText\)/);
    assert.match(sources, /var\(--bgcard\)/);
    assert.match(sources, /var\(--primary\)/);
  });
});

describe("pontos de acesso e navegação", () => {
  it("login avisa sobre os documentos com links", () => {
    const source = read("src/app/login/page.tsx");
    assert.match(source, /href="\/termos"/);
    assert.match(source, /href="\/privacidade"/);
    assert.match(source, /Ao continuar/);
  });

  it("cadastro exige aceite explícito e envia acceptedTerms", () => {
    const source = read("src/app/register/page.tsx");
    assert.match(source, /type="checkbox"/);
    assert.match(source, /required/);
    assert.match(source, /acceptedTerms/);
    assert.match(source, /disabled=\{loading \|\| !acceptedTerms\}/);
    assert.match(source, /href="\/termos"/);
    assert.match(source, /href="\/privacidade"/);
  });

  it("about e perfil expõem os links sem novo item na Sidebar", () => {
    const about = read("src/app/about/page.tsx");
    const profile = read("src/app/profile/_components/ProfileClient.tsx");
    const sidebar = read("src/components/Sidebar.tsx");

    for (const source of [about, profile]) {
      assert.match(source, /href="\/termos"/);
      assert.match(source, /href="\/privacidade"/);
    }

    assert.doesNotMatch(sidebar, /href="\/termos"|href="\/privacidade"/);
  });
});

describe("aceite persistido no servidor", () => {
  it("a API de cadastro valida o aceite e grava versão/data", () => {
    const source = read("src/app/api/auth/register/route.ts");
    assert.match(source, /acceptedTerms !== true/);
    assert.match(source, /status: 400/);
    assert.match(source, /tx\.usuario\.upsert/);
    assert.match(source, /termsAcceptedAt: acceptedAt/);
    assert.match(source, /termsVersion: TERMS_VERSION/);
    assert.match(source, /prisma\.\$transaction/);
  });

  it("getOrCreateUsuario não concede aceite automaticamente", () => {
    const source = read("src/lib/usuario.ts");

    const createBlock = source.slice(
      source.indexOf("if (!usuario)"),
      source.indexOf("} else {"),
    );
    assert.doesNotMatch(createBlock, /termsAcceptedAt|termsVersion/);
    assert.match(source, /export async function getAuthenticatedUsuario/);
    assert.match(source, /return usuario\?\.termsAcceptedAt \? usuario : null/);
  });

  it("schema declara os campos mapeados", () => {
    const schema = read("prisma/schema.prisma");
    assert.match(
      schema,
      /termsAcceptedAt DateTime\? @map\("terms_accepted_at"\)/,
    );
    assert.match(
      schema,
      /termsVersion\s+String\?\s+@map\("terms_version"\)/,
    );
  });

  it("migration é estrutural, idempotente e sem alteração de dados", () => {
    const sql = read("prisma/migrations/20261201_add_terms_acceptance.sql");
    assert.match(sql, /ADD COLUMN IF NOT EXISTS terms_accepted_at/);
    assert.match(sql, /ADD COLUMN IF NOT EXISTS terms_version/);
    assert.doesNotMatch(sql, /\b(DELETE|UPDATE|INSERT)\b/i);
  });
});

describe("registro dos testes", () => {
  it("inclui legal.test.ts no npm test", () => {
    const pkg = JSON.parse(read("package.json")) as {
      scripts?: { test?: string };
    };
    assert.match(pkg.scripts?.test ?? "", /tests\/legal\.test\.ts/);
  });

  it("documenta a conformidade no AGENTS.md", () => {
    const agents = read("AGENTS.md");
    assert.match(agents, /Conformidade SaaS e LGPD/);
    assert.match(agents, /terms_accepted_at/);
    assert.match(agents, /\/termos/);
    assert.match(agents, /\/privacidade/);
  });
});
