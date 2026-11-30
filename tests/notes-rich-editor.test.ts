import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  noteContentToHtml,
  sanitizeNoteHtml,
  stripHtml,
} from "../src/lib/note-html.ts";
import {
  MAX_NOTE_CONTENT_LENGTH,
  noteMatchesSearch,
  validateNoteInput,
} from "../src/lib/notes.ts";

function readSource(relativePath: string) {
  return fs.readFileSync(path.resolve(process.cwd(), relativePath), "utf8");
}

describe("sanitização de HTML das anotações", () => {
  it("normaliza as tags geradas pelo execCommand", () => {
    assert.equal(
      sanitizeNoteHtml("<b>negrito</b> e <i>itálico</i>"),
      "<strong>negrito</strong> e <em>itálico</em>",
    );
    assert.equal(
      sanitizeNoteHtml("<div>um</div><div>dois</div>"),
      "<p>um</p><p>dois</p>",
    );
    assert.equal(
      sanitizeNoteHtml('<span style="font-weight: 700">forte</span>'),
      "<strong>forte</strong>",
    );
    assert.equal(
      sanitizeNoteHtml('<span style="font-style: italic">itálico</span>'),
      "<em>itálico</em>",
    );
    assert.equal(
      sanitizeNoteHtml(
        '<span style="text-decoration: underline">sublinhado</span>',
      ),
      "<u>sublinhado</u>",
    );
  });

  it("preserva a allowlist de formatação", () => {
    const html =
      "<p>texto <strong>b</strong> <em>i</em> <u>u</u></p><ul><li>um</li></ul><ol><li>dois</li></ol><br>";

    assert.equal(sanitizeNoteHtml(html), html);
  });

  it("remove scripts, eventos, URLs e comentários", () => {
    assert.equal(sanitizeNoteHtml("<script>alert(1)</script>texto"), "texto");
    assert.equal(
      sanitizeNoteHtml('<img src=x onerror="alert(1)">'),
      "",
    );
    assert.equal(
      sanitizeNoteHtml('<a href="javascript:alert(1)">link</a>'),
      "link",
    );
    assert.equal(sanitizeNoteHtml("<!-- comentário -->texto"), "texto");
    assert.equal(
      sanitizeNoteHtml("<svg><script>alert(1)</script></svg>"),
      "",
    );
    assert.equal(sanitizeNoteHtml("<math><mi>x</mi></math>"), "");
  });

  it("sobrevive a payloads malformados", () => {
    const malformed = sanitizeNoteHtml("<scr<script>ipt>alert(1)</script>");

    assert.doesNotMatch(malformed, /<script/i);
    assert.doesNotMatch(malformed, /alert/);
    assert.ok(malformed.includes("scr"));
  });

  it("trata atributos com > dentro de aspas", () => {
    assert.equal(
      sanitizeNoteHtml('<p title="a>b">ok</p>'),
      "<p>ok</p>",
    );
  });

  it("é idempotente com entidades", () => {
    const once = sanitizeNoteHtml("<b>a & b</b>");
    assert.equal(once, "<strong>a &amp; b</strong>");
    assert.equal(sanitizeNoteHtml(once), once);
  });

  it("escapa texto solto com menor que", () => {
    assert.equal(sanitizeNoteHtml("5 < 10"), "5 &lt; 10");
  });
});

describe("texto puro das anotações", () => {
  it("extrai texto de parágrafos, listas e quebras", () => {
    assert.equal(
      stripHtml("<p>Olá</p><p>Mundo</p>"),
      "Olá\nMundo",
    );
    assert.equal(
      stripHtml("<ul><li>um</li><li>dois</li></ul>"),
      "um\ndois",
    );
    assert.equal(stripHtml("a<br>b"), "a\nb");
    assert.equal(stripHtml("&nbsp;&amp;&lt;"), "&<");
  });

  it("preserva quebras de linha de notas legadas", () => {
    assert.equal(stripHtml("linha1\nlinha2"), "linha1\nlinha2");
  });

  it("converte texto legado para HTML seguro", () => {
    assert.equal(
      noteContentToHtml("linha1\nlinha2"),
      "linha1<br>linha2",
    );
    assert.equal(noteContentToHtml("5 < 10"), "5 &lt; 10");
    assert.equal(noteContentToHtml("<b>x</b>"), "<strong>x</strong>");
    assert.equal(noteContentToHtml(null), "");
  });
});

describe("integração da validação com o sanitizador", () => {
  it("sanitiza o conteúdo antes de devolver o payload", () => {
    assert.equal(
      validateNoteInput({
        title: "Teste",
        content: "<script>alert(1)</script><p>ok</p>",
      }).content,
      "<p>ok</p>",
    );
  });

  it("busca no texto visível mesmo com HTML", () => {
    assert.equal(
      noteMatchesSearch(
        { title: "Nota", content: "<p>Comprar <strong>pão</strong></p>" },
        "pao",
      ),
      true,
    );
  });

  it("limita o tamanho pelo texto visível", () => {
    assert.throws(
      () =>
        validateNoteInput({
          title: "Teste",
          content: `<p>${"a".repeat(MAX_NOTE_CONTENT_LENGTH + 1)}</p>`,
        }),
      /no máximo 20000/,
    );
  });

  it("mantém texto legado com menor que sem escapar duas vezes", () => {
    assert.equal(
      validateNoteInput({ title: "Teste", content: "5 < 10" }).content,
      "5 < 10",
    );
    assert.equal(
      noteContentToHtml(validateNoteInput({ title: "Teste", content: "5 < 10" }).content),
      "5 &lt; 10",
    );
  });
});

describe("editor rico e rotas dedicadas", () => {
  it("intercepta colagem como texto limpo", () => {
    const editor = readSource("src/app/notes/_components/NotesEditorPage.tsx");

    assert.match(editor, /function handlePaste/);
    assert.match(editor, /event\.preventDefault\(\)/);
    assert.match(editor, /getData\("text\/plain"\)/);
    assert.match(editor, /onPaste=\{handlePaste\}/);
  });

  it("cobre negrito, AA, Tab/Shift+Tab e listas", () => {
    const editor = readSource("src/app/notes/_components/NotesEditorPage.tsx");
    const toolbar = readSource("src/app/notes/_components/NoteToolbar.tsx");

    assert.match(editor, /event\.key\.toLowerCase\(\) === "b"/);
    assert.match(editor, /runCommand\("bold"\)/);
    assert.match(editor, /function handleToggleCase/);
    assert.match(editor, /removeAllRanges\(\)/);
    assert.match(editor, /addRange\(range\)/);
    assert.match(editor, /event\.key === "Tab"/);
    assert.match(editor, /handleIndent\(event\.shiftKey\)/);
    assert.match(editor, /document\.execCommand\("insertText", false, INDENT\)/);
    assert.match(editor, /document\.execCommand\(outdent \? "outdent" : "indent"\)/);
    assert.match(editor, /runCommand\("insertUnorderedList"\)/);
    assert.match(editor, /runCommand\("insertOrderedList"\)/);
    assert.match(editor, /listItem\.querySelector\("li"\)/);

    assert.match(toolbar, /sticky top-0 z-10/);
    assert.match(toolbar, /role="toolbar"/);
    assert.match(toolbar, />\s*AA\s*</);
    assert.match(toolbar, /onMouseDown=\{preventFocusLoss\}/);
    assert.match(toolbar, /ListIndentIncrease/);
    assert.match(toolbar, /ListIndentDecrease/);
  });

  it("salva em rotas dedicadas com trava e feedback", () => {
    const editor = readSource("src/app/notes/_components/NotesEditorPage.tsx");
    const newPage = readSource("src/app/notes/new/page.tsx");
    const list = readSource("src/app/notes/_components/NotesPageClient.tsx");

    assert.match(newPage, /NotesEditorPage note=\{null\}/);
    assert.match(editor, /submitLockRef = useRef\(false\)/);
    assert.match(editor, /if \(submitLockRef\.current\) return/);
    assert.match(editor, /disabled=\{isSubmitting\}/);
    assert.match(editor, /method: note \? "PATCH" : "POST"/);
    assert.match(editor, /note \? `\/api\/notes\/\$\{note\.id\}` : "\/api\/notes"/);
    assert.match(editor, /toast\.success\(note \? "Anotação atualizada!" : "Anotação criada!"\)/);
    assert.match(editor, /router\.push\("\/notes"\)/);
    assert.match(editor, /<ConfirmModal/);
    assert.match(list, /href="\/notes\/new"/);
    assert.doesNotMatch(list, /NoteEditorModal/);
  });

  it("cards navegam para a página de edição", () => {
    const card = readSource("src/app/notes/_components/NoteCard.tsx");

    assert.match(card, /router\.push\(href\)/);
    assert.match(card, /const href = `\/notes\/\$\{note\.id\}`/);
    assert.match(card, /stripHtml\(note\.content\)/);
    assert.match(card, /role="link"/);
  });

  it("registra títulos dinâmicos no MobileHeader", () => {
    const header = readSource("src/components/MobileHeader.tsx");

    assert.match(header, /dynamicPageHeaders/);
    assert.match(header, /title: "Nova anotação"/);
    assert.match(header, /title: "Editar anotação"/);
    assert.match(
      header,
      /dynamicPageHeaders\.find\(\(\{ pattern \}\) => pattern\.test\(pathname\)\)/,
    );
  });
});
