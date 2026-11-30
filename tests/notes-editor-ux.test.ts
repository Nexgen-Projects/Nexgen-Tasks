import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { parseListShortcut } from "../src/lib/note-editor.ts";
import { NOTE_EMOJI_CATEGORIES } from "../src/lib/note-emojis.ts";
import { sanitizeNoteHtml } from "../src/lib/note-html.ts";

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

describe("listas ordenadas com start", () => {
  it("preserva apenas start válido em <ol>", () => {
    assert.equal(
      sanitizeNoteHtml('<ol start="10"><li>um</li></ol>'),
      '<ol start="10"><li>um</li></ol>',
    );
    assert.equal(
      sanitizeNoteHtml('<ol start="1"><li>um</li></ol>'),
      "<ol><li>um</li></ol>",
    );
    assert.equal(
      sanitizeNoteHtml('<ol type="a" start="10" class="x"><li>um</li></ol>'),
      '<ol start="10"><li>um</li></ol>',
    );
  });

  it("descarta start inválido ou em outras tags", () => {
    for (const value of ["0", "10000", "abc", "-1", "1.5", ""]) {
      assert.equal(
        sanitizeNoteHtml(`<ol start="${value}"><li>um</li></ol>`),
        "<ol><li>um</li></ol>",
      );
    }

    assert.equal(
      sanitizeNoteHtml('<ul start="10"><li>um</li></ul>'),
      "<ul><li>um</li></ul>",
    );
    assert.equal(
      sanitizeNoteHtml('<p start="10">um</p>'),
      "<p>um</p>",
    );
    assert.equal(
      sanitizeNoteHtml('<ol data-start="10"><li>um</li></ol>'),
      "<ol><li>um</li></ol>",
    );
  });

  it("normaliza zeros à esquerda e é idempotente", () => {
    assert.equal(
      sanitizeNoteHtml('<ol start="010"><li>um</li></ol>'),
      '<ol start="10"><li>um</li></ol>',
    );

    const once = sanitizeNoteHtml('<ol start="10"><li>um</li></ol>');
    assert.equal(sanitizeNoteHtml(once), once);
  });
});

describe("atalho de listas", () => {
  it("reconhece N. e - no início da linha", () => {
    assert.deepEqual(parseListShortcut("1."), { kind: "ordered", start: 1 });
    assert.deepEqual(parseListShortcut("10."), { kind: "ordered", start: 10 });
    assert.deepEqual(parseListShortcut("9999."), {
      kind: "ordered",
      start: 9999,
    });
    assert.deepEqual(parseListShortcut("-"), { kind: "unordered" });
  });

  it("ignora números fora da faixa e texto depois do prefixo", () => {
    for (const value of [
      "0.",
      "10000.",
      "10. item",
      "abc.",
      "--",
      "- item",
    ]) {
      assert.equal(parseListShortcut(value), null);
    }
  });
});

describe("editor de listas e emojis", () => {
  it("não aninha listas em itens existentes e garante caret no li vazio", () => {
    const editor = readSource("src/app/notes/_components/NotesEditorPage.tsx");

    assert.match(editor, /parseListShortcut\(linePrefix\)/);
    assert.match(editor, /block\.tagName === "LI"/);
    assert.match(editor, /block\.closest\("li"\)/);
    assert.match(editor, /document\.execCommand\("delete"\)/);
    assert.match(editor, /item\.appendChild\(document\.createElement\("br"\)\)/);
    assert.match(editor, /range\.setStart\(item, 0\)/);
    assert.match(editor, /syncEditorContent\(\)/);
    assert.match(editor, /onInput=\{syncEditorContent\}/);
    assert.match(editor, /data-empty=\{editorEmpty/);
  });

  it("insere emoji apenas quando a seleção está no editor", () => {
    const editor = readSource("src/app/notes/_components/NotesEditorPage.tsx");

    assert.match(editor, /function handleInsertEmoji/);
    assert.match(
      editor,
      /editor\.contains\(selection\.getRangeAt\(0\)\.startContainer\)/,
    );
    assert.match(editor, /range\.selectNodeContents\(editor\)/);
    assert.match(editor, /range\.collapse\(false\)/);
    assert.match(editor, /document\.execCommand\("insertText", false, emoji\)/);
    assert.match(editor, /onInsertEmoji=\{handleInsertEmoji\}/);
  });

  it("ancora o popover na toolbar e fecha ao inserir ou com Escape", () => {
    const toolbar = readSource("src/app/notes/_components/NoteToolbar.tsx");

    assert.match(toolbar, /Smile/);
    assert.match(toolbar, /aria-haspopup="dialog"/);
    assert.match(toolbar, /aria-expanded=\{popoverVisible\}/);
    assert.match(toolbar, /id="note-emoji-popover"/);
    assert.match(toolbar, /role="dialog"/);
    assert.match(
      toolbar,
      /className="relative flex flex-wrap items-center gap-1"/,
    );
    assert.match(toolbar, /absolute left-0 top-full z-30/);
    assert.match(toolbar, /max-h-\[55dvh\]/);
    assert.match(toolbar, /overflow-y-auto/);
    assert.match(toolbar, /NOTE_EMOJI_CATEGORIES/);
    assert.match(toolbar, /setEmojiOpen\(false\)/);
    assert.match(toolbar, /event\.key === "Escape"/);
    assert.match(toolbar, /onInsertEmoji\(item\.char\)/);
  });

  it("mantém a paleta fora dos literais pictográficos", () => {
    const source = readSource("src/lib/note-emojis.ts");

    assert.match(source, /String\.fromCodePoint/);
    assert.doesNotMatch(source, /[\p{Extended_Pictographic}]/u);
    assert.ok(NOTE_EMOJI_CATEGORIES.length >= 4);

    for (const category of NOTE_EMOJI_CATEGORIES) {
      assert.ok(category.label.length > 0);
      assert.ok(category.emojis.length >= 6);

      for (const item of category.emojis) {
        assert.ok(item.label.length > 0);
        assert.ok(item.char.length > 0);
      }
    }
  });
});
