/**
 * Utilitários puros de HTML das anotações.
 *
 * O editor salva HTML leve no mesmo campo `content` (TEXT), sem alteração de schema.
 * Antes de persistir, o HTML passa por uma allowlist estrita. Notas antigas em texto
 * puro continuam válidas: `noteContentToHtml` escapa o texto e converte `\n` em `<br>`.
 */

export const ALLOWED_NOTE_TAGS = [
  "p",
  "br",
  "strong",
  "em",
  "u",
  "ul",
  "ol",
  "li",
] as const;

const ALLOWED_TAGS = new Set<string>(ALLOWED_NOTE_TAGS);

const DANGEROUS_BLOCK_TAGS = [
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "svg",
  "math",
  "noscript",
  "template",
  "link",
  "meta",
  "base",
];

const TAG_ALIASES: Record<string, string> = {
  b: "strong",
  i: "em",
  div: "p",
};

const BREAK_TAGS = new Set([
  "br",
  "p",
  "div",
  "li",
  "ul",
  "ol",
  "blockquote",
  "pre",
  "section",
  "article",
  "header",
  "footer",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "table",
  "thead",
  "tbody",
  "tr",
  "td",
  "th",
]);

const HTML_TAG_HINT =
  /<\/?(?:p|br|strong|em|u|ul|ol|li|div|b|i|span)(?:\s[^>]*)?>/i;

/**
 * Indica se o conteúdo veio do editor rico. Texto legado sem tags continua
 * sendo tratado como texto puro (e escapado na renderização).
 */
export function isNoteHtml(value: string): boolean {
  return HTML_TAG_HINT.test(value);
}

type Token =
  | { type: "text"; value: string }
  | { type: "open"; name: string; attrs: string }
  | { type: "close"; name: string };

function isNameChar(char: string | undefined): boolean {
  return char !== undefined && /[a-zA-Z0-9:-]/.test(char);
}

/**
 * Avança até o `>` de uma tag, respeitando aspas. Retorna -1 se não fechar.
 */
function readTagEnd(input: string, start: number): number {
  let quote: string | null = null;

  for (let index = start; index < input.length; index++) {
    const char = input[index];

    if (quote) {
      if (char === quote) quote = null;
      continue;
    }

    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }

    if (char === ">") return index;
  }

  return -1;
}

/**
 * Remove blocos perigosos com seu conteúdo (script, style, svg, math...).
 * É um scanner, não uma regex sobre o HTML inteiro.
 */
function removeDangerousBlocks(input: string): string {
  const lower = input.toLowerCase();
  let output = "";
  let cursor = 0;

  while (cursor < input.length) {
    const lt = input.indexOf("<", cursor);
    if (lt === -1) {
      output += input.slice(cursor);
      break;
    }

    output += input.slice(cursor, lt);

    if (input.startsWith("<!--", lt)) {
      const end = input.indexOf("-->", lt + 4);
      cursor = end === -1 ? input.length : end + 3;
      continue;
    }

    let blocked: string | null = null;

    for (const tag of DANGEROUS_BLOCK_TAGS) {
      const open = `<${tag}`;
      if (!lower.startsWith(open, lt)) continue;

      const next = input[lt + open.length];
      if (
        next === undefined ||
        next === ">" ||
        next === "/" ||
        /\s/.test(next)
      ) {
        blocked = tag;
        break;
      }
    }

    if (!blocked) {
      output += "<";
      cursor = lt + 1;
      continue;
    }

    const openEnd = readTagEnd(input, lt + 1 + blocked.length);
    if (openEnd === -1) {
      cursor = input.length;
      continue;
    }

    if (input.slice(lt, openEnd + 1).trimEnd().endsWith("/>")) {
      cursor = openEnd + 1;
      continue;
    }

    const closeStart = lower.indexOf(`</${blocked}`, openEnd + 1);
    if (closeStart === -1) {
      cursor = input.length;
      continue;
    }

    const closeEnd = readTagEnd(input, closeStart + 2 + blocked.length);
    cursor = closeEnd === -1 ? input.length : closeEnd + 1;
  }

  return output;
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let text = "";
  let cursor = 0;

  const flushText = () => {
    if (!text) return;
    tokens.push({ type: "text", value: text });
    text = "";
  };

  while (cursor < input.length) {
    if (input[cursor] !== "<") {
      text += input[cursor];
      cursor++;
      continue;
    }

    if (input.startsWith("<!--", cursor)) {
      const end = input.indexOf("-->", cursor + 4);
      cursor = end === -1 ? input.length : end + 3;
      continue;
    }

    const next = input[cursor + 1];
    if (next === undefined) {
      text += "<";
      cursor++;
      continue;
    }

    if (next === "!" || next === "?") {
      const end = readTagEnd(input, cursor + 2);
      cursor = end === -1 ? input.length : end + 1;
      continue;
    }

    const closing = next === "/";
    const nameStart = cursor + (closing ? 2 : 1);
    let nameEnd = nameStart;

    while (isNameChar(input[nameEnd])) nameEnd++;

    const name = input.slice(nameStart, nameEnd).toLowerCase();

    if (!name || !/[a-zA-Z]/.test(name[0])) {
      text += "<";
      cursor++;
      continue;
    }

    const tagEnd = readTagEnd(input, nameEnd);
    if (tagEnd === -1) {
      text += "<";
      cursor++;
      continue;
    }

    const attrs = input.slice(nameEnd, tagEnd);
    flushText();
    tokens.push(
      closing ? { type: "close", name } : { type: "open", name, attrs },
    );
    cursor = tagEnd + 1;
  }

  flushText();
  return tokens;
}

function decodeEntities(value: string): string {
  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity: string) => {
    const normalized = entity.toLowerCase();

    if (normalized.startsWith("#x")) {
      const code = Number.parseInt(normalized.slice(2), 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match;
    }

    if (normalized.startsWith("#")) {
      const code = Number.parseInt(normalized.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match;
    }

    switch (normalized) {
      case "amp":
        return "&";
      case "lt":
        return "<";
      case "gt":
        return ">";
      case "quot":
        return '"';
      case "apos":
        return "'";
      case "nbsp":
        return "\u00a0";
      default:
        return match;
    }
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function extractStyle(attrs: string): string {
  const match = attrs.match(
    /style\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i,
  );
  return match ? (match[1] ?? match[2] ?? match[3] ?? "") : "";
}

type OpenTag = { tag: string; start?: number };

function extractOlStart(attrs: string): number | undefined {
  const match = attrs.match(
    /(?:^|\s)start\s*=\s*(?:"(\d{1,4})"|'(\d{1,4})'|(\d{1,4}))(?=\s|\/?$)/i,
  );
  if (!match) return undefined;

  const value = Number.parseInt(match[1] ?? match[2] ?? match[3] ?? "", 10);
  if (!Number.isInteger(value) || value < 1 || value > 9999) {
    return undefined;
  }

  // `start="1"` é o padrão do HTML e não precisa ser persistido.
  return value > 1 ? value : undefined;
}

function mapOpenTag(name: string, attrs: string): OpenTag | null {
  const alias = TAG_ALIASES[name];
  if (alias) return { tag: alias };

  if (name === "span") {
    const style = extractStyle(attrs);
    if (!style) return null;
    if (/font-weight\s*:\s*(bold|bolder|[6-9]00)/i.test(style)) {
      return { tag: "strong" };
    }
    if (/font-style\s*:\s*(italic|oblique)/i.test(style)) {
      return { tag: "em" };
    }
    if (/text-decoration[^;]*underline/i.test(style)) {
      return { tag: "u" };
    }
    return null;
  }

  if (!ALLOWED_TAGS.has(name)) return null;

  if (name === "ol") {
    return { tag: "ol", start: extractOlStart(attrs) };
  }

  return { tag: name };
}

function mapCloseTag(name: string): string | null {
  const alias = TAG_ALIASES[name];
  if (alias) return alias;
  return ALLOWED_TAGS.has(name) ? name : null;
}

/**
 * Sanitiza o HTML do editor e normaliza o que o `execCommand` produz:
 * `<b>` vira `<strong>`, `<i>` vira `<em>`, `<div>` vira `<p>` e spans
 * com negrito/itálico/sublinhado viram as tags semânticas.
 */
export function sanitizeNoteHtml(input: string): string {
  if (typeof input !== "string" || !input.trim()) return "";

  const tokens = tokenize(removeDangerousBlocks(input));
  const output: string[] = [];
  const stack: string[] = [];
  const spanStack: string[] = [];

  const closeTop = () => {
    const tag = stack.pop();
    if (tag) output.push(`</${tag}>`);
  };

  const closeUntil = (tag: string) => {
    const index = stack.lastIndexOf(tag);
    if (index === -1) return;

    while (stack.length - 1 > index) closeTop();
    closeTop();
  };

  for (const token of tokens) {
    if (token.type === "text") {
      output.push(escapeHtml(decodeEntities(token.value)));
      continue;
    }

    if (token.type === "open") {
      const mapped = mapOpenTag(token.name, token.attrs);
      if (!mapped) continue;

      const tag = mapped.tag;

      if (tag === "br") {
        output.push("<br>");
        continue;
      }

      if (token.name === "span") spanStack.push(tag);

      if ((tag === "p" || tag === "li") && stack[stack.length - 1] === tag) {
        closeTop();
      }

      const startAttribute =
        tag === "ol" && mapped.start ? ` start="${mapped.start}"` : "";
      output.push(`<${tag}${startAttribute}>`);
      stack.push(tag);
      continue;
    }

    let tag: string | null;

    if (token.name === "span") {
      tag = spanStack.pop() ?? null;
    } else {
      tag = mapCloseTag(token.name);
    }

    if (!tag || tag === "br") continue;
    closeUntil(tag);
  }

  while (stack.length) closeTop();

  return output.join("").trim();
}

/**
 * Extrai texto puro do conteúdo para preview, busca e contagem de caracteres.
 * Também aceita texto legado (sem tags) e preserva quebras de linha.
 */
export function stripHtml(input: string | null | undefined): string {
  if (typeof input !== "string" || !input) return "";

  const tokens = tokenize(removeDangerousBlocks(input));
  let text = "";

  for (const token of tokens) {
    if (token.type === "text") {
      text += decodeEntities(token.value);
      continue;
    }

    const normalized = TAG_ALIASES[token.name] ?? token.name;
    if (BREAK_TAGS.has(token.name) || BREAK_TAGS.has(normalized)) {
      text += "\n";
    }
  }

  return text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[\t \u00a0]+/g, " ").trim())
    .join("\n")
    .replace(/\n+/g, "\n")
    .trim();
}

/**
 * Converte conteúdo persistido para HTML seguro de renderização.
 * Conteúdo legado em texto puro é escapado e tem `\n` convertido em `<br>`.
 */
export function noteContentToHtml(content: string | null | undefined): string {
  if (typeof content !== "string") return "";

  const trimmed = content.trim();
  if (!trimmed) return "";

  if (isNoteHtml(trimmed)) {
    return sanitizeNoteHtml(trimmed);
  }

  return escapeHtml(trimmed)
    .replace(/\r\n?/g, "\n")
    .replace(/\n/g, "<br>");
}
