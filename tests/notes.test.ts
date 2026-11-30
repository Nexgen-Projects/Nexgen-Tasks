import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  MAX_NOTE_CONTENT_LENGTH,
  MAX_NOTE_REQUEST_BODY_BYTES,
  MAX_NOTE_TITLE_LENGTH,
  NOTE_COLOR_PRESETS,
  isNoteRequestBodyWithinLimit,
  normalizeNoteSearch,
  noteMatchesSearch,
  readNoteJsonRequest,
  serializeNote,
  sortNotes,
  toggleNotePin,
  validateNoteInput,
  validateNotePatchInput,
  type NoteItem,
} from "../src/lib/notes.ts";

function readSource(relativePath: string) {
  return fs.readFileSync(path.resolve(process.cwd(), relativePath), "utf8");
}

function makeNote(overrides: Partial<NoteItem> = {}): NoteItem {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    title: "Anotação",
    content: "Conteúdo",
    pinned: false,
    color: "default",
    userId: 7,
    createdAt: "2026-11-30T10:00:00.000Z",
    updatedAt: "2026-11-30T10:00:00.000Z",
    ...overrides,
  };
}

function hexToRgb(hex: string) {
  return hex
    .replace("#", "")
    .match(/../g)!
    .map((channel) => Number.parseInt(channel, 16));
}

function luminance(hex: string) {
  return hexToRgb(hex)
    .map((channel) => channel / 255)
    .map((channel) =>
      channel <= 0.04045
        ? channel / 12.92
        : ((channel + 0.055) / 1.055) ** 2.4,
    )
    .reduce(
      (total, channel, index) =>
        total + channel * [0.2126, 0.7152, 0.0722][index],
      0,
    );
}

function contrastRatio(foreground: string, background: string) {
  const foregroundLuminance = luminance(foreground);
  const backgroundLuminance = luminance(background);
  const lighter = Math.max(foregroundLuminance, backgroundLuminance);
  const darker = Math.min(foregroundLuminance, backgroundLuminance);
  return (lighter + 0.05) / (darker + 0.05);
}

function mixColors(accent: string, background: string, percent: number) {
  const accentRgb = hexToRgb(accent);
  const backgroundRgb = hexToRgb(background);
  const ratio = percent / 100;
  return `#${accentRgb
    .map((channel, index) =>
      Math.round(channel * ratio + backgroundRgb[index] * (1 - ratio))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

function readCssVariable(block: string, name: string) {
  const match = block.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, "i"));
  assert.ok(match, `Variável CSS --${name} ausente`);
  return match[1];
}

function readThemeBlock(css: string, themeId: string) {
  if (themeId === "default") {
    const match = css.match(/:root\s*\{([\s\S]*?)\}/);
    assert.ok(match, "Bloco :root ausente");
    return match[1];
  }

  const start = css.indexOf(`[data-theme="${themeId}"]`);
  assert.ok(start >= 0, `Bloco CSS do tema ${themeId} ausente`);
  const nextTheme = [...css.matchAll(/\[data-theme="([^"]+)"\],\r?\n\.theme-\1\s*\{/g)]
    .find((match) => match.index! > start);
  const end = nextTheme?.index ?? css.indexOf("@theme inline", start);
  assert.ok(end > start, `Fim do bloco do tema ${themeId} ausente`);
  return css.slice(start, end);
}

describe("validação de anotações", () => {
  it("normaliza o payload de criação", () => {
    assert.deepEqual(
      validateNoteInput({
        title: "  Ideia de projeto  ",
        content: "  Texto da anotação  ",
        pinned: true,
        color: "blue",
      }),
      {
        title: "Ideia de projeto",
        content: "Texto da anotação",
        pinned: true,
        color: "blue",
      },
    );
  });

  it("aplica padrões para campos opcionais", () => {
    assert.deepEqual(validateNoteInput({ title: "Sem detalhes" }), {
      title: "Sem detalhes",
      content: null,
      pinned: false,
      color: "default",
    });
  });

  it("rejeita título ausente, vazio ou acima do limite", () => {
    assert.throws(() => validateNoteInput({}), /Título é obrigatório/);
    assert.throws(() => validateNoteInput({ title: "   " }), /Título é obrigatório/);
    assert.throws(
      () => validateNoteInput({ title: "a".repeat(MAX_NOTE_TITLE_LENGTH + 1) }),
      /no máximo 120/,
    );
  });

  it("rejeita conteúdo que não seja texto e limita o tamanho", () => {
    assert.throws(
      () => validateNoteInput({ title: "Teste", content: 123 }),
      /Conteúdo deve ser um texto/,
    );
    assert.throws(
      () =>
        validateNoteInput({
          title: "Teste",
          content: "a".repeat(MAX_NOTE_CONTENT_LENGTH + 1),
        }),
      /no máximo 20000/,
    );
  });

  it("valida fixada e cor", () => {
    assert.throws(
      () => validateNoteInput({ title: "Teste", pinned: "true" }),
      /Fixada deve ser um booleano/,
    );
    assert.throws(
      () => validateNoteInput({ title: "Teste", color: "orange" }),
      /Cor inválida/,
    );
  });

  it("aceita patch parcial e rejeita patch vazio", () => {
    assert.deepEqual(validateNotePatchInput({ pinned: true }), { pinned: true });
    assert.deepEqual(validateNotePatchInput({ content: null }), { content: null });
    assert.throws(() => validateNotePatchInput({}), /Nenhum campo/);
  });
});

describe("corpo da requisição", () => {
  it("limita por bytes e não apenas por caracteres", () => {
    assert.equal(isNoteRequestBodyWithinLimit("a".repeat(100)), true);
    assert.equal(
      isNoteRequestBodyWithinLimit("a".repeat(MAX_NOTE_REQUEST_BODY_BYTES + 1)),
      false,
    );
    assert.equal(
      isNoteRequestBodyWithinLimit("é".repeat(MAX_NOTE_REQUEST_BODY_BYTES / 2 + 1)),
      false,
    );
  });

  it("retorna 400 para JSON inválido e 413 para corpo grande", async () => {
    const invalid = await readNoteJsonRequest(
      new Request("http://localhost/api/notes", {
        method: "POST",
        body: "{",
      }),
    );
    assert.deepEqual(invalid, { status: "invalid-json" });

    const valid = await readNoteJsonRequest(
      new Request("http://localhost/api/notes", {
        method: "POST",
        body: JSON.stringify({ title: "Teste" }),
      }),
    );
    assert.equal(valid.status, "ok");

    const large = await readNoteJsonRequest(
      new Request("http://localhost/api/notes", {
        method: "POST",
        body: "x".repeat(MAX_NOTE_REQUEST_BODY_BYTES + 1),
      }),
    );
    assert.deepEqual(large, { status: "too-large" });
  });
});

describe("busca e ordenação de anotações", () => {
  it("ignora maiúsculas, minúsculas e acentos na busca", () => {
    assert.equal(normalizeNoteSearch("  AÇÃO  "), "acao");
    assert.equal(
      noteMatchesSearch({ title: "Comprar pão", content: "Mercado" }, "pao"),
      true,
    );
    assert.equal(
      noteMatchesSearch({ title: "Comprar pão", content: "Mercado" }, "MERCADO"),
      true,
    );
    assert.equal(
      noteMatchesSearch({ title: "Comprar pão", content: "Mercado" }, "ausente"),
      false,
    );
  });

  it("ordena fixadas primeiro e depois por updatedAt desc", () => {
    const notes = [
      makeNote({ id: "old", pinned: false, updatedAt: "2026-01-01T00:00:00.000Z" }),
      makeNote({ id: "pinned-old", pinned: true, updatedAt: "2026-01-01T00:00:00.000Z" }),
      makeNote({ id: "new", pinned: false, updatedAt: "2026-02-01T00:00:00.000Z" }),
      makeNote({ id: "pinned-new", pinned: true, updatedAt: "2026-02-01T00:00:00.000Z" }),
    ];

    assert.deepEqual(
      sortNotes(notes).map((note) => note.id),
      ["pinned-new", "pinned-old", "new", "old"],
    );
  });

  it("move a nota ao fixar sem mutar a lista e permite restaurar o estado anterior", () => {
    const original = [
      makeNote({ id: "new", updatedAt: "2026-02-01T00:00:00.000Z" }),
      makeNote({ id: "old", updatedAt: "2026-01-01T00:00:00.000Z" }),
    ];

    const optimistic = toggleNotePin(
      original,
      "old",
      true,
      "2026-03-01T00:00:00.000Z",
    );

    assert.deepEqual(
      optimistic.map((note) => note.id),
      ["old", "new"],
    );
    assert.equal(original.find((note) => note.id === "old")?.pinned, false);
    assert.deepEqual(
      sortNotes(original).map((note) => note.id),
      ["new", "old"],
    );
  });
});

describe("serialização", () => {
  it("converte datas para ISO e preserva os campos da nota", () => {
    assert.deepEqual(
      serializeNote({
        id: "00000000-0000-4000-8000-000000000001",
        title: "Teste",
        content: null,
        pinned: false,
        color: "green",
        userId: 7,
        createdAt: new Date("2026-11-30T10:00:00.000Z"),
        updatedAt: new Date("2026-11-30T11:00:00.000Z"),
      }),
      {
        id: "00000000-0000-4000-8000-000000000001",
        title: "Teste",
        content: null,
        pinned: false,
        color: "green",
        userId: 7,
        createdAt: "2026-11-30T10:00:00.000Z",
        updatedAt: "2026-11-30T11:00:00.000Z",
      },
    );
  });
});

describe("schema e migration de anotações", () => {
  it("declara relação cascade, índice e atualização apenas via Prisma", () => {
    const schema = readSource("prisma/schema.prisma");
    const noteStart = schema.indexOf("model Note {");
    const noteEnd = schema.indexOf("model NotificationSettings", noteStart);
    assert.ok(noteStart >= 0 && noteEnd > noteStart);
    const noteModel = schema.slice(noteStart, noteEnd);

    assert.match(schema, /notes\s+Note\[\]/);
    assert.match(noteModel, /onDelete: Cascade/);
    assert.match(noteModel, /updatedAt\s+DateTime\s+@updatedAt/);
    assert.match(noteModel, /@@index\(\[userId, pinned\(sort: Desc\), updatedAt\(sort: Desc\)\]\)/);
    assert.match(noteModel, /@@map\("note"\)/);
    assert.match(schema, /Anotações não rendem XP nem moedas/);
    assert.match(schema, /não há trigger no banco/);
  });

  it("cria tabela, índice, FK e CHECK de forma idempotente", () => {
    const sql = readSource("prisma/migrations/20261130_add_note.sql");

    assert.match(sql, /CREATE TABLE IF NOT EXISTS "note"/);
    assert.match(sql, /FOREIGN KEY \("id_usuario"\)/);
    assert.match(sql, /REFERENCES "usuario"\("id_usuario"\)/);
    assert.match(sql, /ON DELETE CASCADE/);
    assert.match(sql, /CONSTRAINT "note_color_check"/);
    assert.match(sql, /CREATE INDEX IF NOT EXISTS "note_id_usuario_pinned_updated_at_idx"/);
    assert.doesNotMatch(sql, /CREATE TRIGGER/i);
  });
});

describe("APIs de anotações", () => {
  it("protege a coleção e ordena pelo proprietário", () => {
    const route = readSource("src/app/api/notes/route.ts");

    assert.match(route, /getUsuarioId\(\)/);
    assert.match(route, /status: 401/);
    assert.match(route, /where: \{ userId \}/);
    assert.match(route, /orderBy: \[\{ pinned: "desc" \}, \{ updatedAt: "desc" \}\]/);
    assert.match(route, /readNoteJsonRequest/);
    assert.match(route, /status: 413/);
    assert.match(route, /status: 201/);
    assert.match(route, /serializeNote\(note\)/);
  });

  it("atualiza e exclui somente notas do usuário e devolve o PATCH serializado", () => {
    const route = readSource("src/app/api/notes/[id]/route.ts");

    assert.match(route, /params: Promise<\{ id: string \}>/);
    assert.match(route, /await params/);
    assert.match(route, /UUID_PATTERN\.test\(id\)/);
    assert.match(route, /prisma\.\$transaction/);
    assert.match(route, /tx\.note\.updateMany/);
    assert.match(route, /where: \{ id, userId \}/);
    assert.match(route, /tx\.note\.findFirst/);
    assert.match(route, /serializeNote\(updatedNote\)/);
    assert.match(route, /prisma\.note\.deleteMany/);
    assert.match(route, /status: 404/);
  });
});

describe("contraste das cores das anotações", () => {
  it("mantém --text sobre todas as cores com contraste mínimo 4,5:1", () => {
    const css = readSource("src/app/globals.css");
    const themeIds = [
      "default",
      "dark",
      "emerald",
      "aurora",
      "cyberpunk",
      "nebula",
      "dracula",
      "gold",
      "paper",
      "forest",
      "ruby",
      "ocean",
      "eclipse",
    ];

    for (const themeId of themeIds) {
      const block = readThemeBlock(css, themeId);
      const text = readCssVariable(block, "text");
      const bgcard = readCssVariable(block, "bgcard");

      for (const preset of NOTE_COLOR_PRESETS) {
        const background = preset.accent
          ? mixColors(preset.accent, bgcard, preset.mixPercent)
          : bgcard;
        const ratio = contrastRatio(text, background);
        assert.ok(
          ratio >= 4.5,
          `${themeId}/${preset.value} tem contraste ${ratio.toFixed(2)}:1`,
        );
      }
    }
  });
});
