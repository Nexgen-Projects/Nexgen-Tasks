"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Calendar, Flame, Shield, Sparkles, Trophy } from "lucide-react";
import {
  buildYearGrid,
  formatDayLabel,
  formatTooltipLabel,
  getMonthLabels,
  type ActivityRecord,
  type DayCell,
  type WeekColumn,
  type XpLevel,
} from "@/lib/heatmap";

// ---------------------------------------------------------------------------
// API response contract
// ---------------------------------------------------------------------------

export interface AtividadeApiResponse {
  year: number;
  currentYear: number;
  todayKey: string;
  timezone: string;
  records: ActivityRecord[];
  availableYears: number[];
  streakCount: number;
  longestStreak: number;
  bestStreakInYear: number;
  activeDaysInYear: number;
  totalXpInYear: number;
}

// ---------------------------------------------------------------------------
// Shared theme color tokens (mapped to globals.css CSS custom properties)
// ---------------------------------------------------------------------------

const LEVEL_STYLES: Record<XpLevel, string> = {
  0: "var(--heatmap-0)",
  1: "var(--heatmap-1)",
  2: "var(--heatmap-2)",
  3: "var(--heatmap-3)",
  4: "var(--heatmap-4)",
};

const LEGEND_ITEMS: Array<{ level: XpLevel; label: string }> = [
  { level: 0, label: "Sem atividade (0 XP)" },
  { level: 1, label: "1–20 XP" },
  { level: 2, label: "21–50 XP" },
  { level: 3, label: "51–100 XP" },
  { level: 4, label: "100+ XP" },
];

const CELL_SIZE = 12; // px
const CELL_GAP = 3; // px
const COL_WIDTH = CELL_SIZE + CELL_GAP;
const DAY_LABELS = ["Seg", "", "Qua", "", "Sex", "", ""];

// ---------------------------------------------------------------------------
// Skeleton
// ---------------------------------------------------------------------------

export function HeatmapSkeleton() {
  return (
    <div
      role="status"
      aria-label="Carregando mapa de atividade"
      aria-busy="true"
      className="animate-pulse motion-reduce:animate-none space-y-3"
    >
      <div className="flex flex-col gap-4 md:flex-row">
        <div className="flex-1 overflow-x-auto pb-2">
          <div className="inline-block min-w-[780px] space-y-1.5">
            {/* Month labels row */}
            <div className="ml-8 flex gap-9 pb-1">
              {Array.from({ length: 12 }, (_, i) => (
                <div
                  key={i}
                  className="h-3 w-6 rounded bg-[var(--subbackground)]"
                />
              ))}
            </div>
            {/* 7 weekday rows × 53 columns */}
            {Array.from({ length: 7 }, (_, row) => (
              <div key={row} className="flex items-center gap-[3px]">
                <div className="mr-1 h-2.5 w-6 rounded bg-[var(--subbackground)]" />
                {Array.from({ length: 53 }, (_, col) => (
                  <div
                    key={col}
                    className="h-[12px] w-[12px] rounded-[3px] bg-[var(--subbackground)]"
                  />
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* Year selector skeleton */}
        <div className="flex gap-1.5 md:w-20 md:flex-col">
          <div className="h-8 w-16 rounded-lg bg-[var(--subbackground)] md:w-full" />
          <div className="h-8 w-16 rounded-lg bg-[var(--subbackground)] md:w-full" />
        </div>
      </div>

      {/* Legend skeleton */}
      <div className="flex items-center justify-end gap-1.5 pt-1">
        <div className="h-3 w-8 rounded bg-[var(--subbackground)]" />
        {Array.from({ length: 5 }, (_, i) => (
          <div
            key={i}
            className="h-[12px] w-[12px] rounded-[3px] bg-[var(--subbackground)]"
          />
        ))}
        <div className="h-3 w-8 rounded bg-[var(--subbackground)]" />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Stat card
// ---------------------------------------------------------------------------

interface StatCardProps {
  icon: ReactNode;
  label: string;
  value: string | number;
  sub?: string;
}

function StatCard({ icon, label, value, sub }: StatCardProps) {
  return (
    <article className="rounded-[24px] border border-[var(--subbackground)] bg-[var(--bgcard)] p-4 shadow-sm">
      <div className="flex items-center gap-2 text-sm font-medium text-[var(--subText)]">
        {icon}
        <span>{label}</span>
      </div>
      <p className="mt-3 text-3xl font-black text-[var(--text)]">{value}</p>
      {sub && <p className="mt-1 text-sm text-[var(--subText)]">{sub}</p>}
    </article>
  );
}

// ---------------------------------------------------------------------------
// HeatmapGrid
// ---------------------------------------------------------------------------

interface TooltipState {
  cell: DayCell;
  x: number;
  y: number;
  placeBelow: boolean;
}

interface HeatmapGridProps {
  year: number;
  records: ActivityRecord[];
  todayKey: string;
}

function findInitialFocusCoords(
  columns: WeekColumn[],
): { col: number; row: number } {
  let lastValid: { col: number; row: number } = { col: 0, row: 0 };
  for (let c = 0; c < columns.length; c++) {
    for (let r = 0; r < columns[c].days.length; r++) {
      const cell = columns[c].days[r];
      if (!cell) continue;
      lastValid = { col: c, row: r };
      if (cell.isToday) {
        return { col: c, row: r };
      }
    }
  }
  return lastValid;
}

function HeatmapGrid({ year, records, todayKey }: HeatmapGridProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const gridContainerRef = useRef<HTMLDivElement>(null);

  const columns = useMemo(
    () => buildYearGrid(year, records, todayKey),
    [year, records, todayKey],
  );
  const monthLabels = useMemo(() => getMonthLabels(year), [year]);

  const [focusedCoords, setFocusedCoords] = useState<{
    col: number;
    row: number;
  }>(() => findInitialFocusCoords(columns));

  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  // On mobile/narrow viewports, anchor horizontal scroll to the most recent end.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({
      left: el.scrollWidth,
      behavior: prefersReduced ? "auto" : "smooth",
    });
  }, [year]);

  // Dismiss tooltip when clicking/tapping outside the grid.
  useEffect(() => {
    if (!tooltip) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (
        gridContainerRef.current &&
        !gridContainerRef.current.contains(event.target as Node)
      ) {
        setTooltip(null);
      }
    };
    window.addEventListener("pointerdown", handlePointerDown);
    return () => window.removeEventListener("pointerdown", handlePointerDown);
  }, [tooltip]);

  const showTooltipForElement = useCallback(
    (el: HTMLElement, cell: DayCell) => {
      const rect = el.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const clampedX = Math.max(
        110,
        Math.min(window.innerWidth - 110, centerX),
      );
      const placeBelow = rect.top < 56;
      setTooltip({
        cell,
        x: clampedX,
        y: placeBelow ? rect.bottom + 8 : rect.top - 8,
        placeBelow,
      });
    },
    [],
  );

  const focusCellAt = useCallback((col: number, row: number) => {
    const target = gridContainerRef.current?.querySelector<HTMLElement>(
      `[data-grid-pos="${col}-${row}"]`,
    );
    if (target) {
      setFocusedCoords({ col, row });
      target.focus();
    }
  }, []);

  const moveFocus = useCallback(
    (col: number, row: number, dCol: number, dRow: number) => {
      let nextCol = col;
      let nextRow = row;

      for (let steps = 0; steps < columns.length * 7; steps++) {
        nextCol += dCol;
        nextRow += dRow;

        if (dRow !== 0) {
          if (nextRow < 0) {
            nextRow = 6;
            nextCol -= 1;
          } else if (nextRow > 6) {
            nextRow = 0;
            nextCol += 1;
          }
        }

        if (nextCol < 0 || nextCol >= columns.length) return;
        const candidate = columns[nextCol]?.days[nextRow];
        if (candidate) {
          focusCellAt(nextCol, nextRow);
          return;
        }
      }
    },
    [columns, focusCellAt],
  );

  const handleCellKeyDown = useCallback(
    (
      e: KeyboardEvent<HTMLButtonElement>,
      col: number,
      row: number,
      cell: DayCell,
    ) => {
      switch (e.key) {
        case "ArrowLeft":
          e.preventDefault();
          moveFocus(col, row, -1, 0);
          break;
        case "ArrowRight":
          e.preventDefault();
          moveFocus(col, row, 1, 0);
          break;
        case "ArrowUp":
          e.preventDefault();
          moveFocus(col, row, 0, -1);
          break;
        case "ArrowDown":
          e.preventDefault();
          moveFocus(col, row, 0, 1);
          break;
        case "Home": {
          e.preventDefault();
          const firstRow = columns[0]?.days.findIndex(Boolean) ?? -1;
          if (firstRow >= 0) focusCellAt(0, firstRow);
          break;
        }
        case "End": {
          e.preventDefault();
          const lastCol = columns.length - 1;
          for (let r = 6; r >= 0; r--) {
            if (columns[lastCol]?.days[r]) {
              focusCellAt(lastCol, r);
              break;
            }
          }
          break;
        }
        case "Enter":
        case " ":
          e.preventDefault();
          showTooltipForElement(e.currentTarget, cell);
          break;
        case "Escape":
          setTooltip(null);
          break;
      }
    },
    [columns, focusCellAt, moveFocus, showTooltipForElement],
  );

  const hasProtectedDays = records.some((r) => r.protected);

  return (
    <div className="relative flex flex-col gap-3">
      {/* Scrollable horizontal strip on small viewports */}
      <div
        ref={scrollRef}
        onScroll={() => setTooltip(null)}
        className="overflow-x-auto pb-2"
        role="region"
        aria-label={`Mapa de atividade de ${year}`}
      >
        <div
          ref={gridContainerRef}
          style={{ minWidth: columns.length * COL_WIDTH + 34 }}
          className="inline-flex items-start"
        >
          {/* Left weekday labels (Seg, Qua, Sex) */}
          <div
            className="mr-2 flex select-none flex-col"
            aria-hidden="true"
            style={{ gap: CELL_GAP, paddingTop: 20 }}
          >
            {DAY_LABELS.map((label, i) => (
              <div
                key={i}
                className="flex items-center text-[10px] font-medium text-[var(--subText)]"
                style={{ height: CELL_SIZE, lineHeight: `${CELL_SIZE}px` }}
              >
                {label}
              </div>
            ))}
          </div>

          {/* Month labels + Week grid */}
          <div>
            <div
              className="relative mb-1 select-none"
              style={{ height: 16 }}
              aria-hidden="true"
            >
              {monthLabels.map(({ month, col }) => (
                <span
                  key={month}
                  className="absolute text-[10px] font-medium text-[var(--subText)]"
                  style={{ left: col * COL_WIDTH }}
                >
                  {month}
                </span>
              ))}
            </div>

            <div
              role="grid"
              aria-label={`Grade de atividade de ${year}`}
              className="flex"
              style={{ gap: CELL_GAP }}
            >
              {columns.map((col, colIdx) => (
                <div
                  key={colIdx}
                  role="row"
                  className="flex flex-col"
                  style={{ gap: CELL_GAP }}
                >
                  {col.days.map((cell, rowIdx) => {
                    if (cell === null) {
                      return (
                        <div
                          key={rowIdx}
                          role="gridcell"
                          aria-hidden="true"
                          style={{ width: CELL_SIZE, height: CELL_SIZE }}
                        />
                      );
                    }

                    const isTabTarget =
                      focusedCoords.col === colIdx &&
                      focusedCoords.row === rowIdx;
                    const ariaLabel = formatDayLabel(
                      cell.date,
                      cell.xp,
                      cell.protected,
                    );

                    const bgColor =
                      cell.protected && cell.xp === 0 && !cell.isFuture
                        ? "color-mix(in srgb, var(--heatmap-protected) 28%, var(--heatmap-0))"
                        : LEVEL_STYLES[cell.level];

                    return (
                      <button
                        key={rowIdx}
                        type="button"
                        role="gridcell"
                        data-grid-pos={`${colIdx}-${rowIdx}`}
                        tabIndex={isTabTarget ? 0 : -1}
                        aria-label={ariaLabel}
                        onMouseEnter={(e) =>
                          showTooltipForElement(e.currentTarget, cell)
                        }
                        onMouseLeave={() => setTooltip(null)}
                        onFocus={(e) => {
                          setFocusedCoords({ col: colIdx, row: rowIdx });
                          showTooltipForElement(e.currentTarget, cell);
                        }}
                        onBlur={() => setTooltip(null)}
                        onClick={(e) =>
                          showTooltipForElement(e.currentTarget, cell)
                        }
                        onKeyDown={(e) =>
                          handleCellKeyDown(e, colIdx, rowIdx, cell)
                        }
                        style={{
                          width: CELL_SIZE,
                          height: CELL_SIZE,
                          backgroundColor: bgColor,
                          borderColor:
                            cell.protected && !cell.isFuture
                              ? "var(--heatmap-protected)"
                              : "var(--heatmap-border)",
                        }}
                        className={[
                          "block cursor-pointer rounded-[3px] border transition-transform motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bgcard)]",
                          cell.isToday
                            ? "ring-2 ring-[var(--primary)] ring-offset-1 ring-offset-[var(--bgcard)]"
                            : "",
                          cell.isFuture
                            ? "opacity-30"
                            : "motion-safe:hover:scale-125",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--subText)]">
        <div className="flex items-center gap-2">
          {hasProtectedDays && (
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block h-[12px] w-[12px] rounded-[3px] border"
                style={{
                  backgroundColor:
                    "color-mix(in srgb, var(--heatmap-protected) 28%, var(--heatmap-0))",
                  borderColor: "var(--heatmap-protected)",
                }}
              />
              <span>Dia protegido</span>
            </span>
          )}
        </div>

        <div
          className="flex items-center gap-1.5"
          aria-label="Legenda de intensidade de XP"
        >
          <span>Menos</span>
          {LEGEND_ITEMS.map((item) => (
            <span
              key={item.level}
              title={item.label}
              aria-label={item.label}
              className="inline-block h-[12px] w-[12px] rounded-[3px] border"
              style={{
                backgroundColor: LEVEL_STYLES[item.level],
                borderColor: "var(--heatmap-border)",
              }}
            />
          ))}
          <span>Mais</span>
        </div>
      </div>

      {/* Floating tooltip (fixed so horizontal scroll container never clips it) */}
      {tooltip && (
        <div
          role="tooltip"
          style={{
            left: tooltip.x,
            top: tooltip.y,
          }}
          className={`pointer-events-none fixed z-50 -translate-x-1/2 whitespace-nowrap rounded-lg border border-[var(--subbackground)] bg-[var(--text)] px-2.5 py-1.5 text-xs font-semibold text-[var(--bgcard)] shadow-lg ${
            tooltip.placeBelow ? "" : "-translate-y-full"
          }`}
        >
          {formatTooltipLabel(
            tooltip.cell.date,
            tooltip.cell.xp,
            tooltip.cell.protected,
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main AtividadeTab
// ---------------------------------------------------------------------------

export interface AtividadeTabProps {
  streakCount: number;
  longestStreak: number;
  initialYear: number;
  initialTodayKey: string;
  /** Optional shared in-memory state + fetcher provided by ConquistasTabs. */
  cacheByYear?: Record<number, AtividadeApiResponse>;
  errorByYear?: Record<number, string>;
  onEnsureYear?: (year: number) => void;
  onRetryYear?: (year: number) => void;
}

export function AtividadeTab({
  streakCount: initStreak,
  longestStreak: initLongest,
  initialYear,
  initialTodayKey,
  cacheByYear: externalCache,
  errorByYear: externalErrors,
  onEnsureYear,
  onRetryYear,
}: AtividadeTabProps) {
  const [localCache, setLocalCache] = useState<
    Record<number, AtividadeApiResponse>
  >({});
  const [localErrors, setLocalErrors] = useState<Record<number, string>>({});

  const cache = externalCache ?? localCache;
  const errors = externalErrors ?? localErrors;

  const [selectedYear, setSelectedYear] = useState<number>(initialYear);

  const ensureLocalYear = useCallback((year: number) => {
    fetch(`/api/conquistas/atividade?year=${year}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("Erro ao carregar dados de atividade");
        const json: AtividadeApiResponse = await res.json();
        setLocalCache((prev) => ({ ...prev, [year]: json }));
      })
      .catch((err) => {
        setLocalErrors((prev) => ({
          ...prev,
          [year]: err instanceof Error ? err.message : "Erro desconhecido",
        }));
      });
  }, []);

  const data = cache[selectedYear] ?? null;
  const error = errors[selectedYear] ?? null;
  const loading = data === null && error === null;

  useEffect(() => {
    if (cache[selectedYear] || errors[selectedYear]) return;
    if (onEnsureYear) {
      onEnsureYear(selectedYear);
    } else {
      ensureLocalYear(selectedYear);
    }
  }, [selectedYear, cache, errors, onEnsureYear, ensureLocalYear]);

  // Preserve global streak & available years across transitions while a new year loads.
  const latestCached = useMemo(() => {
    const entries = Object.values(cache);
    return entries[0] ?? null;
  }, [cache]);

  const currentYear = data?.currentYear ?? latestCached?.currentYear ?? initialYear;
  const todayKey = data?.todayKey ?? latestCached?.todayKey ?? initialTodayKey;
  const availableYears =
    data?.availableYears ?? latestCached?.availableYears ?? [currentYear];
  const records = data?.records ?? [];
  const streakCount =
    data?.streakCount ?? latestCached?.streakCount ?? initStreak;
  const longestStreak =
    data?.longestStreak ?? latestCached?.longestStreak ?? initLongest;
  const bestStreakInYear = data?.bestStreakInYear ?? 0;
  const activeDaysInYear = data?.activeDaysInYear ?? 0;
  const totalXpInYear = data?.totalXpInYear ?? 0;

  return (
    <div className="flex flex-col gap-6">
      {/* Stat cards */}
      <section className="grid gap-4 md:grid-cols-3">
        <StatCard
          icon={<Flame className="h-5 w-5 text-orange-500" />}
          label="Streak atual"
          value={`${streakCount} ${streakCount === 1 ? "dia" : "dias"}`}
          sub={
            longestStreak > 0
              ? `Recorde geral: ${longestStreak} dias`
              : "Sequência global de dias ativos"
          }
        />
        <StatCard
          icon={<Sparkles className="h-5 w-5 text-[var(--primary)]" />}
          label={`Melhor streak em ${selectedYear}`}
          value={
            loading
              ? "…"
              : `${bestStreakInYear} ${bestStreakInYear === 1 ? "dia" : "dias"}`
          }
          sub={
            !loading && bestStreakInYear === 0
              ? `Sem sequência em ${selectedYear}`
              : undefined
          }
        />
        <StatCard
          icon={<Trophy className="h-5 w-5 text-emerald-500" />}
          label={`Dias ativos em ${selectedYear}`}
          value={loading ? "…" : activeDaysInYear}
          sub={
            !loading
              ? activeDaysInYear > 0
                ? `${totalXpInYear} XP acumulado em ${selectedYear}`
                : `Nenhuma atividade em ${selectedYear}`
              : undefined
          }
        />
      </section>

      {/* Heatmap + Year selector card */}
      <section className="rounded-[28px] border border-[var(--subbackground)] bg-[var(--bgcard)] p-4 shadow-sm sm:p-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-bold text-[var(--text)]">
              <Calendar className="h-5 w-5 text-[var(--primary)]" />
              Mapa de atividade de {selectedYear}
            </h2>
            <p className="mt-1 text-sm text-[var(--subText)]">
              Quadrados mais intensos indicam dias com mais XP ganho.
            </p>
          </div>
          {records.some((r) => r.protected) && (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--subbackground)] px-3 py-1 text-xs font-medium text-[var(--subText)]">
              <Shield className="h-3.5 w-3.5 text-[var(--heatmap-protected)]" />
              Escudo protegeu dias sem perda de streak
            </div>
          )}
        </div>

        {error ? (
          <div className="py-8 text-center">
            <p className="text-sm text-red-500">{error}</p>
            <button
              type="button"
              onClick={() => {
                if (onRetryYear) {
                  onRetryYear(selectedYear);
                } else {
                  setLocalErrors((prev) => {
                    const next = { ...prev };
                    delete next[selectedYear];
                    return next;
                  });
                  ensureLocalYear(selectedYear);
                }
              }}
              className="mt-3 rounded-lg bg-[var(--subbackground)] px-4 py-1.5 text-xs font-semibold text-[var(--text)] hover:opacity-90"
            >
              Tentar novamente
            </button>
          </div>
        ) : loading ? (
          <HeatmapSkeleton />
        ) : (
          /* Mobile: year buttons above map; Desktop (md+): map left, year column right */
          <div className="flex flex-col gap-4 md:flex-row md:items-start">
            {/* Year selector (first on mobile, right column on desktop) */}
            <div
              role="group"
              aria-label="Selecionar ano"
              className="flex flex-wrap gap-1.5 md:order-2 md:w-24 md:shrink-0 md:flex-col"
            >
              {availableYears.map((yr) => {
                const isSelected = yr === selectedYear;
                return (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => setSelectedYear(yr)}
                    aria-pressed={isSelected}
                    className={[
                      "cursor-pointer rounded-lg px-3 py-1.5 text-left text-sm font-semibold transition-colors motion-reduce:transition-none",
                      isSelected
                        ? "bg-[var(--primary)] text-white shadow-sm"
                        : "bg-[var(--subbackground)] text-[var(--subText)] hover:text-[var(--text)]",
                    ].join(" ")}
                  >
                    {yr}
                  </button>
                );
              })}
            </div>

            {/* Heatmap / Empty state */}
            <div className="min-w-0 flex-1 md:order-1">
              {records.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-[var(--subbackground)] bg-[var(--background)] px-6 py-12 text-center text-[var(--subText)]">
                  <Calendar className="h-10 w-10 opacity-45" />
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-[var(--text)]">
                      Nenhuma atividade registrada em {selectedYear}
                    </p>
                    <p className="text-xs">
                      Complete tarefas ou mantenha sua sequência para preencher o
                      mapa deste ano.
                    </p>
                  </div>
                </div>
              ) : (
                <HeatmapGrid
                  key={selectedYear}
                  year={selectedYear}
                  records={records}
                  todayKey={todayKey}
                />
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
