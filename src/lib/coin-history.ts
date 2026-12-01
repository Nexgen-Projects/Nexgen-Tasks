/**
 * Regras puras do histórico de moedas.
 *
 * Sem React, Prisma ou DOM: o mesmo módulo é usado pela API, pela página e
 * pelos testes. O isolamento por usuário fica nas camadas que consultam o
 * banco; aqui só moram rótulos, formatação, filtros e o cursor opaco.
 */

export type CoinHistoryFilter = "all" | "income" | "expense";

export type CoinAmountTone = "income" | "expense" | "neutral";

export type CoinTypeIcon =
  | "list-checks"
  | "target"
  | "calendar-check"
  | "trending-up"
  | "trophy"
  | "shopping-bag"
  | "history"
  | "package"
  | "wrench"
  | "flame"
  | "coins";

export interface CoinTypeMeta {
  readonly label: string;
  readonly icon: CoinTypeIcon;
}

export interface CoinHistoryCursor {
  /** ISO 8601 canônico (saída de `Date#toISOString`). */
  readonly createdAt: string;
  readonly id: string;
}

export interface CoinHistoryEntry {
  readonly id: string;
  readonly type: string;
  readonly amount: number;
  readonly balanceAfter: number;
  readonly description: string | null;
  readonly createdAt: string;
}

export interface CoinHistoryDisplay {
  readonly title: string;
  readonly subtitle: string | null;
  readonly icon: CoinTypeIcon;
}

export const COIN_HISTORY_PAGE_SIZE = 20;
export const COIN_HISTORY_MAX_PAGE_SIZE = 50;

const DEFAULT_TIMEZONE = "America/Sao_Paulo";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CURSOR_SEPARATOR = "|";

/**
 * Tipos gravados hoje em `coin_transaction`. `admin_test` é o marcador
 * interno com `amount = 0` usado pelo Modo Admin; ele nunca aparece no
 * extrato, mas fica mapeado para não cair no rótulo genérico.
 */
const COIN_TYPE_META: Record<string, CoinTypeMeta> = {
  task: { label: "Tarefa concluída", icon: "list-checks" },
  backlog: { label: "Backlog concluído", icon: "target" },
  weekly_task: { label: "Tarefa semanal", icon: "calendar-check" },
  level_up: { label: "Recompensa de nível", icon: "trending-up" },
  achievement: { label: "Conquista", icon: "trophy" },
  purchase: { label: "Compra na Loja", icon: "shopping-bag" },
  streak_recovery: { label: "Restauração de ofensiva", icon: "flame" },
  grant_migration: { label: "Saldo inicial", icon: "history" },
  pack_purchase: { label: "Pacote de moedas", icon: "package" },
  admin_adjust: { label: "Ajuste administrativo", icon: "wrench" },
  admin_test: { label: "Operação interna", icon: "coins" },
};

const FALLBACK_COIN_TYPE_META: CoinTypeMeta = {
  label: "Movimentação de moedas",
  icon: "coins",
};

export function getCoinTypeMeta(type: string | null | undefined): CoinTypeMeta {
  if (!type) return FALLBACK_COIN_TYPE_META;
  return COIN_TYPE_META[type] ?? FALLBACK_COIN_TYPE_META;
}

/**
 * Título e subtítulo de uma linha. A descrição só aparece quando acrescenta
 * informação, evitando repetir o rótulo do tipo.
 */
export function getCoinHistoryDisplay(
  type: string | null | undefined,
  description: string | null | undefined,
): CoinHistoryDisplay {
  const meta = getCoinTypeMeta(type);
  const clean = description?.trim() ?? "";

  return {
    title: meta.label,
    subtitle: clean.length > 0 && clean !== meta.label ? clean : null,
    icon: meta.icon,
  };
}

export function parseCoinHistoryFilter(
  value: string | null | undefined,
): CoinHistoryFilter {
  return value === "income" || value === "expense" ? value : "all";
}

export function getCoinAmountTone(amount: number): CoinAmountTone {
  if (amount > 0) return "income";
  if (amount < 0) return "expense";
  return "neutral";
}

/** `+10`, `-500`, `0`. */
export function formatCoinAmount(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.trunc(amount) : 0;
  return safe > 0 ? `+${safe}` : String(safe);
}

export function resolveCoinHistoryTimezone(
  candidate: string | null | undefined,
): string {
  if (!candidate) return DEFAULT_TIMEZONE;

  try {
    new Intl.DateTimeFormat("pt-BR", { timeZone: candidate });
    return candidate;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

/** `30/11/2026 às 13:05`, sempre no fuso do usuário. */
export function formatCoinHistoryDate(
  value: string | Date,
  timezone: string | null | undefined,
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "Data indisponível";

  const timeZone = resolveCoinHistoryTimezone(timezone);
  const day = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone,
  }).format(date);
  const time = new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(date);

  return `${day} às ${time}`;
}

export function encodeCoinCursor(input: {
  createdAt: string | Date;
  id: string;
}): string {
  const iso =
    input.createdAt instanceof Date
      ? input.createdAt.toISOString()
      : new Date(input.createdAt).toISOString();
  return `${iso}${CURSOR_SEPARATOR}${input.id}`;
}

/**
 * Cursor opaco `createdAtISO|id`. Qualquer valor fora do formato canônico
 * retorna `null` para a API responder 400 em vez de paginar errado.
 */
export function decodeCoinCursor(
  value: string | null | undefined,
): CoinHistoryCursor | null {
  if (!value) return null;

  const separatorIndex = value.indexOf(CURSOR_SEPARATOR);
  if (separatorIndex <= 0) return null;

  const createdAt = value.slice(0, separatorIndex);
  const id = value.slice(separatorIndex + 1);
  if (!UUID_REGEX.test(id)) return null;

  const parsed = new Date(createdAt);
  if (Number.isNaN(parsed.getTime())) return null;
  if (parsed.toISOString() !== createdAt) return null;

  return { createdAt, id };
}

/**
 * Recebe a página buscada com `limit + 1` linhas. Se veio uma linha extra,
 * a última linha visível vira o cursor da próxima página.
 */
export function getNextCoinCursor(
  items: ReadonlyArray<{ createdAt: string | Date; id: string }>,
  limit: number,
): string | null {
  if (items.length <= limit) return null;
  const last = items[limit - 1];
  return last ? encodeCoinCursor(last) : null;
}

export function clampCoinHistoryLimit(
  value: string | null | undefined,
): number {
  const parsed = Number.parseInt(value ?? "", 10);
  if (!Number.isInteger(parsed) || parsed < 1) {
    return COIN_HISTORY_PAGE_SIZE;
  }
  return Math.min(parsed, COIN_HISTORY_MAX_PAGE_SIZE);
}
