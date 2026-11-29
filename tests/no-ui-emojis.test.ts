/**
 * tests/no-ui-emojis.test.ts
 *
 * Trava automatizada para impedir o retorno de emojis (e glifos de ícone como ✕)
 * na interface do Nexgen Tasks, garantindo que ícones venham apenas da lucide-react.
 *
 * Como funciona:
 *   - Varre recursivamente os arquivos de código/estilo em `src/` (.ts, .tsx, .js, .jsx, .css).
 *   - Detecta caracteres com `\p{Extended_Pictographic}` ou `\p{Emoji_Presentation}`,
 *     além de glifos de ícone comuns (`✕`, `✖`, `✔`, `✅`, `❌`, etc.).
 *   - Exclui explicitamente símbolos tipográficos/legais que pertencem a
 *     `Extended_Pictographic` mas não são emojis de UI (`©`, `®`, `™`), evitando
 *     falsos positivos (ex.: mojibake legado com `©`).
 *   - Permite uma lista pequena e explícita de exceções por arquivo, cada uma
 *     documentada com o motivo.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const SRC_ROOT = path.resolve(import.meta.dirname, "..", "src");

/** Diretórios ignorados por conterem código gerado automaticamente. */
const IGNORED_DIRS = new Set(["generated", ".next", "node_modules"]);

/**
 * Exceções explícitas por caminho relativo a `src/` (use barras `/`).
 * Adicione apenas arquivos onde um caractere pictográfico é estritamente
 * necessário (ex.: exemplos de conteúdo do usuário), sempre com justificativa.
 */
const ALLOWED_EMOJI_FILES: ReadonlyMap<string, string> = new Map([
  // Exemplo: ["lib/sample-user-content.ts", "Dados fictícios representando texto digitado pelo usuário"],
]);

/**
 * Símbolos Unicode de texto/legais que aparecem em `\p{Extended_Pictographic}`
 * mas não têm apresentação de emoji por padrão e não são usados como ícone.
 */
const ALLOWED_TEXT_SYMBOLS = new Set([
  "\u00A9", // © COPYRIGHT SIGN (também evita falso positivo em strings com mojibake)
  "\u00AE", // ® REGISTERED SIGN
  "\u2122", // ™ TRADE MARK SIGN
]);

/**
 * Casa emojis pictográficos e glifos usados indevidamente como ícone (ex.: ✕).
 */
const EMOJI_OR_GLYPH_ICON_RE =
  /[\p{Emoji_Presentation}\p{Extended_Pictographic}\u2715\u2716]/gu;

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx|js|jsx|css|mjs)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe("Padrão de ícones — nenhum emoji em arquivos de src/", () => {
  it("não contém emojis ou glifos de ícone fora da lista de exceções", () => {
    const files = collectSourceFiles(SRC_ROOT);
    const violations: string[] = [];

    for (const filePath of files) {
      const rel = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");
      if (ALLOWED_EMOJI_FILES.has(rel)) continue;

      const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
      lines.forEach((line, idx) => {
        const matches = line.match(EMOJI_OR_GLYPH_ICON_RE);
        if (!matches) return;

        const disallowed = matches.filter((m) => !ALLOWED_TEXT_SYMBOLS.has(m));
        if (disallowed.length > 0) {
          violations.push(
            `src/${rel}:${idx + 1} -> [${disallowed.join(", ")}] ${line.trim()}`,
          );
        }
      });
    }

    assert.equal(
      violations.length,
      0,
      `Foram encontrados emojis/glifos de ícone na UI (use lucide-react):\n${violations.join("\n")}`,
    );
  });
});
