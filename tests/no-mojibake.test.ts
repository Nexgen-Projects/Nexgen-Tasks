import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const PROJECT_ROOT = path.resolve(import.meta.dirname, "..");
const SCAN_ROOTS = ["src", "scripts", "docs"].map((dir) =>
  path.join(PROJECT_ROOT, dir),
);
const IGNORED_DIRS = new Set(["generated", ".next", "node_modules", "coverage"]);
const TEXT_FILE_RE = /\.(?:ts|tsx|js|jsx|mjs|cjs|css|md|mdx|sql|json|ya?ml)$/i;

// Nenhuma exceção é necessária: sequências de mojibake não são conteúdo válido.
const ALLOWED_MOJIBAKE_FILES: ReadonlyMap<string, string> = new Map();

const MOJIBAKE_RE =
  /\u00C3[^\x00-\x7F]|\u00C2(?:\s|[^\x00-\x7F])|\u00E2\u20AC|\uFFFD/gu;

function collectTextFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];

  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue;

    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTextFiles(fullPath));
    } else if (TEXT_FILE_RE.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

describe("Codificação — nenhum mojibake em src/, scripts/ e docs/", () => {
  it("não contém sequências típicas de UTF-8 lido como Latin-1/Windows-1252", () => {
    const violations: string[] = [];

    for (const root of SCAN_ROOTS) {
      for (const filePath of collectTextFiles(root)) {
        const relativePath = path
          .relative(PROJECT_ROOT, filePath)
          .replace(/\\/g, "/");
        if (ALLOWED_MOJIBAKE_FILES.has(relativePath)) continue;

        const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
        lines.forEach((line, index) => {
          const matches = line.match(MOJIBAKE_RE);
          if (!matches) return;

          violations.push(
            `${relativePath}:${index + 1} -> [${matches.join(", ")}] ${line.trim()}`,
          );
        });
      }
    }

    assert.equal(
      violations.length,
      0,
      `Foram encontradas sequências de mojibake:\n${violations.join("\n")}`,
    );
  });
});
