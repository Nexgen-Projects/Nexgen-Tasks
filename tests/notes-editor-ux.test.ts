import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

function readSource(relativePath: string) {
  return fs.readFileSync(path.resolve(process.cwd(), relativePath), "utf8");
}

describe("busca de anotações", () => {
  it("exibe apenas o botão de limpar customizado", () => {
    const client = readSource("src/app/notes/_components/NotesPageClient.tsx");
    const css = readSource("src/app/globals.css");

    assert.equal((client.match(/aria-label="Limpar busca"/g) ?? []).length, 1);
    assert.match(client, /notes-search-input/);
    assert.match(css, /\.notes-search-input::-webkit-search-cancel-button/);
    assert.match(css, /\.notes-search-input::-webkit-search-decoration/);
    assert.match(css, /\.notes-search-input::-ms-clear/);
  });
});

describe("sidebar", () => {
  it("distribui o padding dos itens sem reintroduzir rolagem", () => {
    const sidebar = readSource("src/components/Sidebar.tsx");
    const css = readSource("src/app/globals.css");

    assert.match(sidebar, /rounded-xl px-3 py-2/);
    assert.doesNotMatch(sidebar, /rounded-xl px-3 py-1\.5/);
    assert.match(
      sidebar,
      /sidebar-scroll flex-1 space-y-3 overflow-y-auto px-3 py-2/,
    );
    assert.match(css, /\.sidebar-scroll\s*\{/);
  });
});
