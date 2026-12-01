/**
 * streak-utils.ts — Fonte única de verdade para cálculos de streak.
 *
 * Sem dependências de Prisma, React ou DOM, permitindo testes diretos via
 * `node --experimental-strip-types --test`.
 *
 * Consumidores:
 *   - `src/lib/heatmap.ts` → `computeBestStreakInDates` (card "Melhor streak em AAAA")
 *   - `src/app/api/cron/notifications/route.ts` → `runStreakProtection`
 *   - `src/lib/gamification.ts` → `computeTaskCompletionStreakUpdate`
 *   - `scripts/recalc-longest-streak.ts` → `computeLongestStreak`
 *
 * Regra oficial aprovada:
 *   - Dias protegidos (escudo / congelamento) CONTAM para `longestStreak`.
 *   - No cron de proteção, `streakCount` NÃO é alterado (apenas preservado).
 */

const DEFAULT_TIMEZONE = "America/Sao_Paulo";
const MS_PER_DAY = 86_400_000;

/**
 * Diferença em dias inteiros de calendário entre duas chaves `YYYY-MM-DD`.
 * Usa Date.UTC para ser imune a transições de horário de verão (DST).
 */
export function differenceInCalendarDaysUtc(
  fromDateKey: string,
  toDateKey: string,
): number {
  const [fromYear, fromMonth, fromDay] = fromDateKey.split("-").map(Number);
  const [toYear, toMonth, toDay] = toDateKey.split("-").map(Number);
  const fromTime = Date.UTC(fromYear, fromMonth - 1, fromDay);
  const toTime = Date.UTC(toYear, toMonth - 1, toDay);

  return Math.round((toTime - fromTime) / MS_PER_DAY);
}

/**
 * Converte um instante Date para a chave de calendário `YYYY-MM-DD`
 * no fuso IANA informado (fallback para America/Sao_Paulo).
 */
export function getDateKeyInTimezone(
  date: Date,
  timezone?: string | null,
): string {
  const tz = resolveStreakTimezone(timezone);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const y = parts.find((p) => p.type === "year")?.value ?? "2000";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";

  return `${y}-${m}-${d}`;
}

/**
 * Converte a chave `YYYY-MM-DD` em meia-noite UTC — o formato usado pelas
 * colunas `@db.Date` (`last_active_day` e `streak_history.activity_date`).
 * Usar UTC evita deslocar o dia conforme o fuso do servidor.
 */
export function dateKeyToUtcDate(dateKey: string): Date {
  return new Date(`${dateKey}T00:00:00.000Z`);
}

/**
 * Converte uma coluna `@db.Date` (que chega do Prisma como meia-noite UTC)
 * na chave `YYYY-MM-DD` correspondente.
 */
export function dateOnlyKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function resolveStreakTimezone(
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
 * Calcula, em uma única passagem sobre datas `YYYY-MM-DD` ordenadas em ordem
 * crescente:
 *   - `longestStreak`: maior sequência contínua de dias consecutivos no histórico
 *   - `currentRunFromEnd`: tamanho da sequência contínua que termina na última data
 */
export function computeStreakRuns(sortedDates: string[]): {
  longestStreak: number;
  currentRunFromEnd: number;
} {
  if (sortedDates.length === 0) {
    return { longestStreak: 0, currentRunFromEnd: 0 };
  }

  let best = 1;
  let current = 1;

  for (let i = 1; i < sortedDates.length; i++) {
    const diffDays = differenceInCalendarDaysUtc(
      sortedDates[i - 1],
      sortedDates[i],
    );

    if (diffDays === 1) {
      current += 1;
      if (current > best) best = current;
    } else if (diffDays > 1) {
      current = 1;
    }
    // diffDays === 0: duplicata no mesmo dia — ignora sem quebrar nem somar
  }

  return { longestStreak: best, currentRunFromEnd: current };
}

/**
 * Retorna a maior sequência de dias consecutivos em uma lista ordenada de
 * chaves `YYYY-MM-DD`. Todos os dias presentes contam (inclusive protegidos).
 */
export function computeLongestStreak(sortedDates: string[]): number {
  return computeStreakRuns(sortedDates).longestStreak;
}

/**
 * Retorna o tamanho da sequência atual terminando na última data da lista
 * ordenada de chaves `YYYY-MM-DD`.
 */
export function computeCurrentRunFromEnd(sortedDates: string[]): number {
  return computeStreakRuns(sortedDates).currentRunFromEnd;
}

export type StreakHistoryDay = {
  date: string;
  protected: boolean;
  xpEarned: number;
};

export type AchievementStreakRuns = {
  longestEligibleStreak: number;
  currentEligibleRunFromEnd: number;
  eligibleRuns: number[];
};

export function isRealStreakDay(
  day: Pick<StreakHistoryDay, "protected" | "xpEarned">,
): boolean {
  return !day.protected || day.xpEarned > 0;
}

export function countRealStreakDays(
  sortedDays: readonly StreakHistoryDay[],
): number {
  const realDates = new Set<string>();

  for (const day of sortedDays) {
    if (isRealStreakDay(day)) {
      realDates.add(day.date);
    }
  }

  return realDates.size;
}

export function computeAchievementStreakRuns(
  sortedDays: readonly StreakHistoryDay[],
): AchievementStreakRuns {
  const days: StreakHistoryDay[] = [];

  for (const day of sortedDays) {
    const previous = days.at(-1);
    if (previous?.date === day.date) {
      days[days.length - 1] = {
        date: day.date,
        protected: previous.protected && day.protected,
        xpEarned: previous.xpEarned + day.xpEarned,
      };
    } else {
      days.push({ ...day });
    }
  }

  const eligibleRuns: number[] = [];
  let currentEligibleRunFromEnd = 0;
  let runStart = 0;

  while (runStart < days.length) {
    let runEnd = runStart + 1;
    while (
      runEnd < days.length &&
      differenceInCalendarDaysUtc(days[runEnd - 1].date, days[runEnd].date) === 1
    ) {
      runEnd += 1;
    }

    let firstRealIndex = -1;
    let lastRealIndex = -1;

    for (let i = runStart; i < runEnd; i += 1) {
      if (isRealStreakDay(days[i])) {
        if (firstRealIndex === -1) firstRealIndex = i;
        lastRealIndex = i;
      }
    }

    if (firstRealIndex === -1) {
      currentEligibleRunFromEnd = 0;
    } else {
      // Proteção só conta como ponte entre dias reais; extremidades são descartadas.
      const eligibleLength = lastRealIndex - firstRealIndex + 1;
      eligibleRuns.push(eligibleLength);
      currentEligibleRunFromEnd = eligibleLength;
    }

    runStart = runEnd;
  }

  return {
    longestEligibleStreak: eligibleRuns.reduce(
      (longest, length) => Math.max(longest, length),
      0,
    ),
    currentEligibleRunFromEnd,
    eligibleRuns,
  };
}

/**
 * Calcula a atualização de streak ao concluir uma tarefa no fluxo de gamificação
 * (`applyTaskCompletionReward`), preservando exatamente a regra incremental:
 * - mesmo dia (`diff === 0`): mantém `Math.max(1, streakCount)`
 * - dia seguinte (`diff === 1`): `streakCount + 1`
 * - lacuna ou primeiro dia: `1`
 * - `longestStreak`: `Math.max(longestStreak, nextStreakCount)`
 */
export function computeTaskCompletionStreakUpdate(input: {
  streakCount: number;
  longestStreak: number;
  lastActiveDayKey: string | null;
  todayKey: string;
}): {
  daysSinceLastActivity: number | null;
  isFirstTaskOfDay: boolean;
  nextStreakCount: number;
  nextLongestStreak: number;
} {
  const daysSinceLastActivity = input.lastActiveDayKey
    ? differenceInCalendarDaysUtc(input.lastActiveDayKey, input.todayKey)
    : null;

  const isFirstTaskOfDay =
    daysSinceLastActivity === null || daysSinceLastActivity !== 0;

  let nextStreakCount: number;
  if (daysSinceLastActivity === 0) {
    nextStreakCount = Math.max(1, input.streakCount);
  } else if (daysSinceLastActivity === 1) {
    nextStreakCount = input.streakCount + 1;
  } else {
    nextStreakCount = 1;
  }

  return {
    daysSinceLastActivity,
    isFirstTaskOfDay,
    nextStreakCount,
    nextLongestStreak: Math.max(input.longestStreak, nextStreakCount),
  };
}

// ---------------------------------------------------------------------------
// Lógica do cron de proteção de streak (desacoplada do Prisma para testes)
// ---------------------------------------------------------------------------

export interface StreakProtectionCandidate {
  id_usuario: number;
  streakCount: number;
  longestStreak: number;
  streakShields: number;
  streakFrozenUntil: Date | null;
}

export interface StreakProtectionStore {
  findCandidateUsers: () => Promise<StreakProtectionCandidate[]>;
  hasHistoryForDate: (userId: number, date: Date) => Promise<boolean>;
  createProtectedHistoryFreeze: (userId: number, date: Date) => Promise<void>;
  consumeShieldAndCreateProtectedHistory: (
    userId: number,
    date: Date,
  ) => Promise<void>;
  getSortedHistoryDateKeys: (userId: number) => Promise<string[]>;
  updateLongestStreak: (
    userId: number,
    longestStreak: number,
  ) => Promise<void>;
  /**
   * Zera a ofensiva e preserva o valor perdido (`previous_streak`) para a
   * restauração paga. Deve ser condicional: se o usuário restaurou ou concluiu
   * tarefa no meio do caminho, nada é sobrescrito.
   */
  resetStreakCount: (
    userId: number,
    lostStreakCount: number,
    missedDate: Date,
  ) => Promise<void>;
  syncAchievementsForUser: (userId: number) => Promise<void>;
}

/**
 * Executa a rotina diária de proteção/reset de streak para `yesterday` (baseado em `now`):
 * - Se já existe atividade/proteção ontem, não faz nada.
 * - Se `streakCount > 0` e há congelamento ativo ou escudo disponível:
 *   - registra dia protegido em `streak_history` (`xpEarned=0`, `protected=true`)
 *   - NÃO altera `streakCount` (mantém o valor atual)
 *   - recalcula a sequência contando o dia protegido e atualiza `longestStreak`
 *     se `max(longestStreak, sequência) > longestStreak`
 *   - quando `longestStreak` aumenta, dispara avaliação de conquistas
 * - Usuários sem streak ativo são ignorados; escudo e congelador permanecem intactos.
 * - Caso contrário, se `streakCount > 0`, zera `streakCount`.
 */
export async function runStreakProtection(
  store: StreakProtectionStore,
  now: Date,
): Promise<{
  protectedDays: number;
  resetStreaks: number;
  longestStreakUpdated: number;
}> {
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  yesterday.setHours(0, 0, 0, 0);

  const users = await store.findCandidateUsers();

  let protectedDays = 0;
  let resetStreaks = 0;
  let longestStreakUpdated = 0;

  async function syncProtectedLongestStreak(
    userId: number,
    previousLongestStreak: number,
  ) {
    const sortedDates = await store.getSortedHistoryDateKeys(userId);
    const currentRun = computeCurrentRunFromEnd(sortedDates);
    const nextLongest = Math.max(previousLongestStreak, currentRun);

    if (nextLongest > previousLongestStreak) {
      await store.updateLongestStreak(userId, nextLongest);
      longestStreakUpdated += 1;
      await store.syncAchievementsForUser(userId);
    }
  }

  for (const user of users) {
    if (user.streakCount <= 0) {
      continue;
    }

    const alreadyExists = await store.hasHistoryForDate(
      user.id_usuario,
      yesterday,
    );
    if (alreadyExists) {
      continue;
    }

    if (user.streakFrozenUntil && user.streakFrozenUntil >= yesterday) {
      await store.createProtectedHistoryFreeze(user.id_usuario, yesterday);
      await syncProtectedLongestStreak(user.id_usuario, user.longestStreak);
      protectedDays += 1;
      continue;
    }

    if (user.streakShields > 0) {
      await store.consumeShieldAndCreateProtectedHistory(
        user.id_usuario,
        yesterday,
      );
      await syncProtectedLongestStreak(user.id_usuario, user.longestStreak);
      protectedDays += 1;
      continue;
    }

    if (user.streakCount > 0) {
      await store.resetStreakCount(
        user.id_usuario,
        user.streakCount,
        yesterday,
      );
      resetStreaks += 1;
    }
  }

  return { protectedDays, resetStreaks, longestStreakUpdated };
}
