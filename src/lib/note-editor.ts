/**
 * Regras puras do editor de anotações.
 *
 * A detecção do atalho de lista fica fora do componente para poder ser
 * testada sem DOM. O editor chama `parseListShortcut` quando o usuário
 * pressiona Espaço no início de uma linha.
 */

export type NoteListShortcut =
  | { kind: "ordered"; start: number }
  | { kind: "unordered" };

const ORDERED_SHORTCUT = /^(\d{1,4})\.$/;
const UNORDERED_SHORTCUT = /^-$/;

/**
 * Interpreta o texto antes do caret na linha atual, ainda sem o espaço.
 *
 * - `"10."` vira lista ordenada começando em 10.
 * - `"-"` vira lista com marcadores.
 * - Qualquer outro texto (inclusive `"10. item"`) não é atalho.
 */
export function parseListShortcut(linePrefix: string): NoteListShortcut | null {
  if (UNORDERED_SHORTCUT.test(linePrefix)) {
    return { kind: "unordered" };
  }

  const match = linePrefix.match(ORDERED_SHORTCUT);
  if (!match) return null;

  const start = Number.parseInt(match[1], 10);
  if (!Number.isInteger(start) || start < 1 || start > 9999) {
    return null;
  }

  return { kind: "ordered", start };
}
