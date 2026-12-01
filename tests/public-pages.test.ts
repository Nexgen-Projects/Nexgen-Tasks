import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fs from "node:fs";
import path from "node:path";

function read(relativePath: string) {
  return fs.readFileSync(path.resolve(process.cwd(), relativePath), "utf8");
}

describe("acesso público em proxy.ts para /about, /sobre e /help", () => {
  it("mantém /about, /sobre e /help fora das rotas protegidas e fora do gate de aceite de termos", () => {
    const proxySource = read("proxy.ts");

    for (const publicPath of ["/about", "/sobre", "/help", "/termos", "/privacidade"]) {
      assert.doesNotMatch(
        proxySource,
        new RegExp(`"${publicPath.replace("/", "\\/")}`),
        `${publicPath} não deve entrar no proxy`,
      );
    }

    assert.match(proxySource, /if \(!isProtectedPath\(pathname\) && !isAcceptTermsPath\)/);
  });

  it("garante que /about, /sobre e /help não exigem sessão nem acessam o banco", () => {
    for (const file of [
      "src/app/about/page.tsx",
      "src/app/help/page.tsx",
      "src/app/sobre/page.tsx",
    ]) {
      const source = read(file);
      assert.doesNotMatch(
        source,
        /getServerSession|getUsuarioId|getOrCreateUsuario|prisma\./,
      );
    }
  });
});

describe("conteúdo atualizado e compatibilidade visual de /about e /help", () => {
  const pages = ["src/app/about/page.tsx", "src/app/help/page.tsx"];

  it("cobre todas as áreas atuais do produto nas páginas Sobre e Ajuda", () => {
    const requiredTokens = [
      /Tarefas/i,
      /Agenda/i,
      /Backlog/i,
      /\/notes/,
      /Restauração de Ofensiva/i,
      /Conquistas/i,
      /Loja/i,
      /12 temas/i,
      /Claro/i,
      /Escuro/i,
      /Papel/,
      /Floresta/,
      /Rubi/,
      /Oceano Profundo/,
      /Eclipse Solar/,
      /Mercado Pago/,
      /\/friends/,
      /Perfil/i,
      /\/termos/,
      /\/privacidade/,
    ];

    for (const page of pages) {
      const source = read(page);
      for (const token of requiredTokens) {
        assert.match(source, token, `${page} deve cobrir ${token}`);
      }
    }
  });

  it("usa apenas tokens de tema compatíveis com paper e layout responsivo mobile", () => {
    for (const page of pages) {
      const source = read(page);
      assert.doesNotMatch(
        source,
        /text-(blue|violet|emerald|orange)-300|text-white/,
      );
      assert.match(source, /bg-\[var\(--background\)\]/);
      assert.match(source, /bg-\[var\(--bgcard\)\]/);
      assert.match(source, /text-\[var\(--text\)\]/);
      assert.match(source, /text-\[var\(--subText\)\]/);
      assert.match(source, /min-w-0/);
      assert.match(source, /flex-wrap/);
      assert.match(source, /break-words/);
    }
  });
});
