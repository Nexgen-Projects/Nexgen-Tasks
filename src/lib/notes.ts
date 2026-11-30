import { isNoteHtml, sanitizeNoteHtml, stripHtml } from "./note-html.ts";

export const MAX_NOTE_TITLE_LENGTH = 120;
export const MAX_NOTE_CONTENT_LENGTH = 20_000;
export const MAX_NOTE_REQUEST_BODY_BYTES = 128 * 1024;

const NOTE_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidNoteId(id: string): boolean {
  return NOTE_ID_PATTERN.test(id);
}

export const NOTE_COLOR_PRESETS = [
  { value: "default", label: "Sem cor", accent: null, mixPercent: 0 },
  { value: "yellow", label: "Amarelo", accent: "#facc15", mixPercent: 16 },
  { value: "blue", label: "Azul", accent: "#60a5fa", mixPercent: 16 },
  { value: "green", label: "Verde", accent: "#4ade80", mixPercent: 16 },
  { value: "pink", label: "Rosa", accent: "#f472b6", mixPercent: 16 },
  { value: "purple", label: "Roxo", accent: "#c084fc", mixPercent: 16 },
] as const;

export type NoteColor = (typeof NOTE_COLOR_PRESETS)[number]["value"];

export interface NotePayload {
  title: string;
  content: string | null;
  pinned: boolean;
  color: NoteColor;
}

export interface NotePatchPayload {
  title?: string;
  content?: string | null;
  pinned?: boolean;
  color?: NoteColor;
}

export interface NoteItem extends NotePayload {
  id: string;
  userId: number;
  createdAt: string;
  updatedAt: string;
}

export type NoteJsonRequestResult =
  | { status: "ok"; payload: unknown }
  | { status: "invalid-json" }
  | { status: "too-large" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isNoteColor(value: unknown): value is NoteColor {
  return NOTE_COLOR_PRESETS.some((preset) => preset.value === value);
}

export function getNoteColorPreset(color: NoteColor) {
  return NOTE_COLOR_PRESETS.find((preset) => preset.value === color)!;
}

export function getNoteColorBackground(color: NoteColor) {
  const preset = getNoteColorPreset(color);
  return preset.accent
    ? `color-mix(in srgb, ${preset.accent} ${preset.mixPercent}%, var(--bgcard))`
    : "var(--bgcard)";
}

function validateTitle(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("Título é obrigatório");
  }

  const title = value.trim();
  if (!title) {
    throw new Error("Título é obrigatório");
  }
  if (title.length > MAX_NOTE_TITLE_LENGTH) {
    throw new Error(`Título deve ter no máximo ${MAX_NOTE_TITLE_LENGTH} caracteres`);
  }

  return title;
}

function validateContent(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== "string") {
    throw new Error("Conteúdo deve ser um texto");
  }

  const sanitized = isNoteHtml(value)
    ? sanitizeNoteHtml(value)
    : value.trim();
  const plainText = stripHtml(sanitized);

  if (!plainText) {
    return null;
  }
  if (plainText.length > MAX_NOTE_CONTENT_LENGTH) {
    throw new Error(
      `Conteúdo deve ter no máximo ${MAX_NOTE_CONTENT_LENGTH} caracteres`,
    );
  }

  return sanitized;
}

function validatePinned(value: unknown): boolean {
  if (value === undefined) {
    return false;
  }
  if (typeof value !== "boolean") {
    throw new Error("Fixada deve ser um booleano");
  }

  return value;
}

function validateColor(value: unknown): NoteColor {
  if (value === undefined) {
    return "default";
  }
  if (!isNoteColor(value)) {
    throw new Error("Cor inválida");
  }

  return value;
}

export function validateNoteInput(data: unknown): NotePayload {
  if (!isRecord(data)) {
    throw new Error("Dados inválidos");
  }

  return {
    title: validateTitle(data.title),
    content: validateContent(data.content),
    pinned: validatePinned(data.pinned),
    color: validateColor(data.color),
  };
}

export function validateNotePatchInput(data: unknown): NotePatchPayload {
  if (!isRecord(data)) {
    throw new Error("Dados inválidos");
  }

  const patch: NotePatchPayload = {};
  let hasField = false;

  if ("title" in data) {
    patch.title = validateTitle(data.title);
    hasField = true;
  }
  if ("content" in data) {
    patch.content = validateContent(data.content);
    hasField = true;
  }
  if ("pinned" in data) {
    patch.pinned = validatePinned(data.pinned);
    hasField = true;
  }
  if ("color" in data) {
    patch.color = validateColor(data.color);
    hasField = true;
  }

  if (!hasField) {
    throw new Error("Nenhum campo para atualizar");
  }

  return patch;
}

export function isNoteRequestBodyWithinLimit(body: string): boolean {
  return (
    new TextEncoder().encode(body).byteLength <= MAX_NOTE_REQUEST_BODY_BYTES
  );
}

export async function readNoteJsonRequest(
  req: Request,
): Promise<NoteJsonRequestResult> {
  const contentLength = Number(req.headers.get("content-length"));
  if (
    Number.isFinite(contentLength) &&
    contentLength > MAX_NOTE_REQUEST_BODY_BYTES
  ) {
    return { status: "too-large" };
  }

  let rawBody: string;
  try {
    rawBody = await req.clone().text();
  } catch {
    return { status: "invalid-json" };
  }

  if (!isNoteRequestBodyWithinLimit(rawBody)) {
    return { status: "too-large" };
  }

  const payload = await req.json().catch(() => null);
  if (payload === null) {
    return { status: "invalid-json" };
  }

  return { status: "ok", payload };
}

export function serializeNote(note: {
  id: string;
  title: string;
  content: string | null;
  pinned: boolean;
  color: string;
  userId: number;
  createdAt: Date;
  updatedAt: Date;
}): NoteItem {
  return {
    id: note.id,
    title: note.title,
    content: note.content,
    pinned: note.pinned,
    color: isNoteColor(note.color) ? note.color : "default",
    userId: note.userId,
    createdAt: note.createdAt.toISOString(),
    updatedAt: note.updatedAt.toISOString(),
  };
}

export function normalizeNoteSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("pt-BR")
    .trim()
    .replace(/\s+/g, " ");
}

export function noteMatchesSearch(
  note: { title: string; content: string | null },
  query: string,
): boolean {
  const normalizedQuery = normalizeNoteSearch(query);
  if (!normalizedQuery) {
    return true;
  }

  return normalizeNoteSearch(
    `${note.title} ${stripHtml(note.content ?? "")}`,
  ).includes(normalizedQuery);
}

export function sortNotes<T extends { pinned: boolean; updatedAt: string }>(
  notes: readonly T[],
): T[] {
  return [...notes].sort((a, b) => {
    if (a.pinned !== b.pinned) {
      return a.pinned ? -1 : 1;
    }

    return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
  });
}

export function toggleNotePin<T extends NoteItem>(
  notes: readonly T[],
  id: string,
  pinned: boolean,
  updatedAt = new Date().toISOString(),
): T[] {
  return sortNotes(
    notes.map((note) =>
      note.id === id ? { ...note, pinned, updatedAt } : note,
    ),
  );
}
