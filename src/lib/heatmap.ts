/**
 * Pure heatmap utilities — no React, no DOM, no DB dependencies.
 *
 * XP brackets (calibrated to actual app XP ranges: 10 XP/task, 20 XP w/ multiplier,
 * achievements 10/25/50/100 XP):
 *   0        → level 0 (empty)
 *   1–20     → level 1
 *   21–50    → level 2
 *   51–100   → level 3
 *   101+     → level 4
 */

export type XpLevel = 0 | 1 | 2 | 3 | 4;

export interface ActivityRecord {
  /** ISO date string "YYYY-MM-DD" */
  date: string;
  xp: number;
  protected: boolean;
}

export interface DayCell {
  /** ISO date string "YYYY-MM-DD" */
  date: string;
  level: XpLevel;
  xp: number;
  protected: boolean;
  isFuture: boolean;
  isToday: boolean;
}

/** A column = one week (Mon–Sun). 7 slots; null means outside the calendar year. */
export interface WeekColumn {
  /** Mon=0 … Sun=6; null for days outside the target year */
  days: Array<DayCell | null>;
}

export interface MonthLabel {
  /** Short month name in pt-BR (Jan, Fev, …) */
  month: string;
  /** 0-based column index where this month starts */
  col: number;
}

const DEFAULT_TIMEZONE = "America/Sao_Paulo";
const MS_PER_DAY = 86_400_000;
const MIN_ACTIVITY_YEAR = 2000;

// ---------------------------------------------------------------------------
// Timezone & Year helpers
// ---------------------------------------------------------------------------

/** Validates an IANA timezone string and falls back to America/Sao_Paulo. */
export function resolveHeatmapTimezone(
  candidate: string | null | undefined,
): string {
  if (!candidate) return DEFAULT_TIMEZONE;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: candidate });
    return candidate;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

/**
 * Computes "today" (`YYYY-MM-DD`) and current calendar year in the given IANA
 * timezone so year rollover (e.g. 2026 -> 2027) follows the user's clock.
 */
export function getTimezoneYearAndTodayKey(
  now: Date,
  timezone?: string | null,
): { year: number; todayKey: string; timezone: string } {
  const tz = resolveHeatmapTimezone(timezone);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const y = parts.find((p) => p.type === "year")?.value ?? "2000";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  const todayKey = `${y}-${m}-${d}`;

  return {
    year: Number(y),
    todayKey,
    timezone: tz,
  };
}

/**
 * Strictly validates `?year=AAAA`. Any malformed string, non-4-digit value,
 * or out-of-range year falls back to `currentYear`.
 */
export function resolveRequestedYear(
  rawYear: string | null | undefined,
  currentYear: number,
): number {
  if (!rawYear) return currentYear;
  const trimmed = rawYear.trim();
  if (!/^\d{4}$/.test(trimmed)) return currentYear;

  const parsed = Number(trimmed);
  if (
    !Number.isInteger(parsed) ||
    parsed < MIN_ACTIVITY_YEAR ||
    parsed > currentYear
  ) {
    return currentYear;
  }

  return parsed;
}

// ---------------------------------------------------------------------------
// XP → level
// ---------------------------------------------------------------------------

/**
 * Maps an XP value to a visual intensity level 0–4:
 * 0 -> 0, 1-20 -> 1, 21-50 -> 2, 51-100 -> 3, >100 -> 4.
 */
export function xpToLevel(xp: number): XpLevel {
  if (xp <= 0) return 0;
  if (xp <= 20) return 1;
  if (xp <= 50) return 2;
  if (xp <= 100) return 3;
  return 4;
}

// ---------------------------------------------------------------------------
// Pure UTC calendar arithmetic (DST-proof across all environments)
// ---------------------------------------------------------------------------

const MONTH_NAMES_PT = [
  "Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
  "Jul", "Ago", "Set", "Out", "Nov", "Dez",
];

function toUtcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Returns ISO weekday index (Mon=0 … Sun=6) from a UTC Date. */
function utcIsoWeekday(date: Date): number {
  return (date.getUTCDay() + 6) % 7;
}

function getYearGridBoundsUtc(year: number): {
  gridStartMs: number;
  totalWeeks: number;
} {
  const jan1 = new Date(Date.UTC(year, 0, 1));
  const dec31 = new Date(Date.UTC(year, 11, 31));

  const startOffset = utcIsoWeekday(jan1);
  const gridStartMs = jan1.getTime() - startOffset * MS_PER_DAY;

  const endOffset = 6 - utcIsoWeekday(dec31);
  const gridEndMs = dec31.getTime() + endOffset * MS_PER_DAY;

  const totalDays = Math.round((gridEndMs - gridStartMs) / MS_PER_DAY) + 1;
  return {
    gridStartMs,
    totalWeeks: totalDays / 7,
  };
}

/**
 * Builds the week-column grid for a full year, GitHub-style.
 *
 * - Columns are weeks (Mon–Sun), left = earliest.
 * - Each column has exactly 7 slots (Mon=0 … Sun=6).
 * - Slots outside the calendar year are `null` (padding).
 * - Handles 52-week and 53-week grids as well as leap years cleanly.
 */
export function buildYearGrid(
  year: number,
  records: ActivityRecord[],
  todayKey: string,
): WeekColumn[] {
  const recordMap = new Map<string, ActivityRecord>();
  for (const r of records) {
    const prev = recordMap.get(r.date);
    if (prev) {
      recordMap.set(r.date, {
        date: r.date,
        xp: prev.xp + r.xp,
        protected: prev.protected || r.protected,
      });
    } else {
      recordMap.set(r.date, r);
    }
  }

  const { gridStartMs, totalWeeks } = getYearGridBoundsUtc(year);
  const columns: WeekColumn[] = [];

  for (let w = 0; w < totalWeeks; w++) {
    const days: Array<DayCell | null> = [];

    for (let d = 0; d < 7; d++) {
      const date = new Date(gridStartMs + (w * 7 + d) * MS_PER_DAY);
      if (date.getUTCFullYear() !== year) {
        days.push(null);
        continue;
      }

      const dateKey = toUtcDateKey(date);
      const rec = recordMap.get(dateKey);
      const xp = rec?.xp ?? 0;

      days.push({
        date: dateKey,
        level: xpToLevel(xp),
        xp,
        protected: rec?.protected ?? false,
        isFuture: dateKey > todayKey,
        isToday: dateKey === todayKey,
      });
    }

    columns.push({ days });
  }

  return columns;
}

/**
 * Returns the column index where each month's label should appear
 * (first column containing the 1st of that month, or any day of that month).
 */
export function getMonthLabels(year: number): MonthLabel[] {
  const { gridStartMs, totalWeeks } = getYearGridBoundsUtc(year);
  const labels: MonthLabel[] = [];
  let seenMonth = -1;

  for (let w = 0; w < totalWeeks; w++) {
    for (let d = 0; d < 7; d++) {
      const date = new Date(gridStartMs + (w * 7 + d) * MS_PER_DAY);
      if (date.getUTCFullYear() !== year) continue;

      const month = date.getUTCMonth();
      if (month !== seenMonth) {
        labels.push({ month: MONTH_NAMES_PT[month], col: w });
        seenMonth = month;
      }
    }
  }

  return labels;
}

// ---------------------------------------------------------------------------
// Tooltip & Aria labels
// ---------------------------------------------------------------------------

const DAY_NAMES_PT = [
  "domingo",
  "segunda-feira",
  "terça-feira",
  "quarta-feira",
  "quinta-feira",
  "sexta-feira",
  "sábado",
];

const MONTH_NAMES_LONG_PT = [
  "jan.", "fev.", "mar.", "abr.", "mai.", "jun.",
  "jul.", "ago.", "set.", "out.", "nov.", "dez.",
];

/**
 * Formats the concise tooltip text:
 *   "27 de nov. de 2026 · 40 XP"
 *   "27 de nov. de 2026 · Sem atividade"
 *   (appends " · Dia protegido" when `isProtected` is true)
 */
export function formatTooltipLabel(
  dateKey: string,
  xp: number,
  isProtected = false,
): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const monthName = MONTH_NAMES_LONG_PT[m - 1];
  const activity = xp > 0 ? `${xp} XP` : "Sem atividade";
  const base = `${d} de ${monthName} de ${y} · ${activity}`;
  return isProtected ? `${base} · Dia protegido` : base;
}

/**
 * Formats the accessible screen-reader label (includes weekday name).
 */
export function formatDayLabel(
  dateKey: string,
  xp: number,
  isProtected = false,
): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const dayName = DAY_NAMES_PT[date.getUTCDay()];
  const monthName = MONTH_NAMES_LONG_PT[m - 1];
  const activity = xp > 0 ? `${xp} XP` : "Sem atividade";
  const base = `${dayName}, ${d} de ${monthName} de ${y} · ${activity}`;
  return isProtected ? `${base} · Dia protegido` : base;
}

/**
 * Computes the longest run of consecutive days within a sorted list of unique
 * `YYYY-MM-DD` date strings.
 */
export function computeBestStreakInDates(sortedDates: string[]): number {
  if (sortedDates.length === 0) return 0;

  let best = 1;
  let current = 1;

  for (let i = 1; i < sortedDates.length; i++) {
    const prevMs = Date.parse(`${sortedDates[i - 1]}T00:00:00.000Z`);
    const currMs = Date.parse(`${sortedDates[i]}T00:00:00.000Z`);
    const diffDays = Math.round((currMs - prevMs) / MS_PER_DAY);

    if (diffDays === 1) {
      current += 1;
      if (current > best) best = current;
    } else if (diffDays > 1) {
      current = 1;
    }
  }

  return best;
}
