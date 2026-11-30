import type {
  AchievementCategory,
  AchievementIcon,
  AchievementRarity,
  UnlockedAchievement,
} from "./achievements-catalog";
import {
  getNewlyUnlockedThemes,
  type ThemeCatalogEntry,
} from "./themes.ts";
import {
  computeAchievementStreakRuns,
  countRealStreakDays,
  type StreakHistoryDay,
} from "./streak-utils.ts";

const DEFAULT_TIMEZONE = "America/Sao_Paulo";
const MS_PER_DAY = 86_400_000;
export const ACHIEVEMENT_XP_PER_LEVEL = 100;

export function resolveTimezone(candidate: string | null | undefined): string {
  if (!candidate) return DEFAULT_TIMEZONE;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: candidate });
    return candidate;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

/** Hora inteira (0–23) no fuso IANA informado */
export function getHourInTimezone(date: Date, tz: string): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hour: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date);
    const parsed = parseInt(
      parts.find((p) => p.type === "hour")?.value ?? "0",
      10,
    );
    return Number.isNaN(parsed) ? date.getUTCHours() : parsed % 24;
  } catch {
    return date.getUTCHours();
  }
}

/** Data-calendário (YYYY-MM-DD) de um instante no fuso IANA informado */
export function getDateKeyInTimezone(date: Date, tz: string): string {
  try {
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
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

/** Colunas @db.Date chegam como meia-noite UTC */
export function dateOnlyKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function dateKeyToUtcMs(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function calendarDaysDiff(fromKey: string, toKey: string): number {
  return Math.round((dateKeyToUtcMs(toKey) - dateKeyToUtcMs(fromKey)) / MS_PER_DAY);
}

function startOfWeekKey(dateKey: string): string {
  const utc = new Date(dateKeyToUtcMs(dateKey));
  const weekday = (utc.getUTCDay() + 6) % 7; // 0 = segunda
  const mondayMs = dateKeyToUtcMs(dateKey) - weekday * MS_PER_DAY;
  return new Date(mondayMs).toISOString().slice(0, 10);
}

function getMonthDayInTimezone(
  date: Date,
  tz: string,
): { month: number; day: number; weekday: string } {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      month: "numeric",
      day: "numeric",
      weekday: "short",
    }).formatToParts(date);
    const month = parseInt(
      parts.find((p) => p.type === "month")?.value ?? "0",
      10,
    );
    const day = parseInt(
      parts.find((p) => p.type === "day")?.value ?? "0",
      10,
    );
    const weekday = parts.find((p) => p.type === "weekday")?.value ?? "";
    return { month, day, weekday };
  } catch {
    const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    return {
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate(),
      weekday: weekdays[date.getUTCDay()],
    };
  }
}

export type EvaluationResult = {
  unlocked: boolean;
  progress: number;
};

export type RawUserAchievementInputs = {
  userId: number;
  level: number;
  xpPoints: number;
  streakCount: number;
  timezone: string | null | undefined;
  totalTasksCompleted: number;
  totalAiQueries: number;
  totalShopPurchases: number;
  totalCoinsSpent?: number;
  totalXpSpent: number;
  peakOverdueTasks: number;
  achievementsXpEnabled: boolean;
  unlockedThemes: string[];
  completedTasksTotal: number;
  urgentCompletedCount: number;
  completedTasksWithDate: Array<{
    data_conclusao: Date | null;
    data_prazo: Date | null;
  }>;
  tasksWithDeadline: Array<{
    createdAt: Date | null;
    data_prazo: Date | null;
  }>;
  pendingWithDeadline: Array<{
    data_prazo: Date | null;
  }>;
  backlogCompletedCount: number;
  completedWeeklySyncs: Array<{
    scheduledDate: Date;
  }>;
  streakHistoryRows: Array<{
    activityDate: Date;
    protected?: boolean;
    xpEarned?: number;
  }>;
  now?: Date;
};

export type UserAchievementMetrics = {
  userId: number;
  level: number;
  xpPoints: number;
  achievementLongestStreak: number;
  streakCount: number;
  activeDays: number;
  totalTasksCompleted: number;
  urgentCompletedCount: number;
  totalAiQueries: number;
  totalShopPurchases: number;
  totalCoinsSpent: number;
  totalXpSpent: number;
  peakOverdueTasks: number;
  previousPeakOverdueTasks: number;
  achievementsXpEnabled: boolean;
  unlockedThemes: string[];
  currentOverdueCount: number;
  pendingDueTodayOrOverdueCount: number;
  completedTodayCount: number;
  maxTasksSingleDay: number;
  onTimeCount: number;
  plannerCount: number;
  backlogCompletedCount: number;
  weeklyCompletedCount: number;
  distinctWeeklyCompletedWeeks: number;
  phoenixEligible: boolean;
  earlyBird: boolean;
  nightOwl: boolean;
  redemption: boolean;
  newYear: boolean;
  friday13: boolean;
  midnight: boolean;
};

export function computeMetricsFromRawData(
  input: RawUserAchievementInputs,
): UserAchievementMetrics {
  const tz = resolveTimezone(input.timezone);
  const todayKey = getDateKeyInTimezone(input.now ?? new Date(), tz);

  const streakHistoryDays: StreakHistoryDay[] = input.streakHistoryRows.map(
    (row) => ({
      date: dateOnlyKey(row.activityDate),
      protected: row.protected ?? false,
      xpEarned: row.xpEarned ?? 0,
    }),
  );
  const achievementStreaks = computeAchievementStreakRuns(streakHistoryDays);
  const activeDays = countRealStreakDays(streakHistoryDays);

  // Teve um streak elegível encerrado de >= 7 dias antes de uma quebra e retomou depois
  const phoenixEligible =
    achievementStreaks.eligibleRuns.length >= 2 &&
    achievementStreaks.eligibleRuns
      .slice(0, -1)
      .some((runLength) => runLength >= 7);

  // Conclusões agrupadas por dia no fuso do usuário + flags baseadas em data_conclusao
  const tasksByDay = new Map<string, number>();
  let onTimeCount = 0;
  let earlyBird = false;
  let nightOwl = false;
  let redemption = false;
  let newYear = false;
  let friday13 = false;
  let midnight = false;

  for (const t of input.completedTasksWithDate) {
    if (!t.data_conclusao) continue;

    const completedKey = getDateKeyInTimezone(t.data_conclusao, tz);
    tasksByDay.set(completedKey, (tasksByDay.get(completedKey) ?? 0) + 1);

    const hour = getHourInTimezone(t.data_conclusao, tz);
    if (hour >= 5 && hour < 7) earlyBird = true;
    if (hour >= 23) nightOwl = true;
    if (hour === 0) midnight = true;

    const { month, day, weekday } = getMonthDayInTimezone(t.data_conclusao, tz);
    if (month === 1 && day === 1) newYear = true;
    if (day === 13 && weekday === "Fri") friday13 = true;

    if (t.data_prazo) {
      const dueKey = dateOnlyKey(t.data_prazo);
      if (completedKey <= dueKey) {
        onTimeCount += 1;
      }
      if (calendarDaysDiff(dueKey, completedKey) >= 30) {
        redemption = true;
      }
    }
  }

  let maxTasksSingleDay = 0;
  for (const count of tasksByDay.values()) {
    if (count > maxTasksSingleDay) maxTasksSingleDay = count;
  }
  const completedTodayCount = tasksByDay.get(todayKey) ?? 0;

  // Regras baseadas em createdAt ignoram tarefas anteriores à migration (createdAt === null)
  let plannerCount = 0;
  for (const t of input.tasksWithDeadline) {
    if (!t.createdAt || !t.data_prazo) continue;
    const createdKey = getDateKeyInTimezone(t.createdAt, tz);
    const dueKey = dateOnlyKey(t.data_prazo);
    if (calendarDaysDiff(createdKey, dueKey) >= 7) {
      plannerCount += 1;
    }
  }

  let currentOverdueCount = 0;
  let pendingDueTodayOrOverdueCount = 0;
  for (const t of input.pendingWithDeadline) {
    if (!t.data_prazo) continue;
    const dueKey = dateOnlyKey(t.data_prazo);
    if (dueKey < todayKey) currentOverdueCount += 1;
    if (dueKey <= todayKey) pendingDueTodayOrOverdueCount += 1;
  }

  const effectivePeakOverdue = Math.max(
    input.peakOverdueTasks,
    currentOverdueCount,
  );

  const weeklyWeeks = new Set<string>();
  for (const sync of input.completedWeeklySyncs) {
    weeklyWeeks.add(startOfWeekKey(dateOnlyKey(sync.scheduledDate)));
  }

  return {
    userId: input.userId,
    level: input.level,
    xpPoints: input.xpPoints,
    achievementLongestStreak: achievementStreaks.longestEligibleStreak,
    streakCount: input.streakCount,
    activeDays,
    totalTasksCompleted: Math.max(
      input.totalTasksCompleted,
      input.completedTasksTotal,
    ),
    urgentCompletedCount: input.urgentCompletedCount,
    totalAiQueries: input.totalAiQueries,
    totalShopPurchases: input.totalShopPurchases,
    totalCoinsSpent: input.totalCoinsSpent ?? input.totalXpSpent,
    totalXpSpent: input.totalXpSpent,
    peakOverdueTasks: effectivePeakOverdue,
    previousPeakOverdueTasks: input.peakOverdueTasks,
    achievementsXpEnabled: input.achievementsXpEnabled,
    unlockedThemes: input.unlockedThemes,
    currentOverdueCount,
    pendingDueTodayOrOverdueCount,
    completedTodayCount,
    maxTasksSingleDay,
    onTimeCount,
    plannerCount,
    backlogCompletedCount: input.backlogCompletedCount,
    weeklyCompletedCount: input.completedWeeklySyncs.length,
    distinctWeeklyCompletedWeeks: weeklyWeeks.size,
    phoenixEligible,
    earlyBird,
    nightOwl,
    redemption,
    newYear,
    friday13,
    midnight,
  };
}

export function evaluateAchievementCode(
  code: string,
  m: UserAchievementMetrics,
): EvaluationResult {
  switch (code) {
    // Tarefas
    case "tasks_1":
      return { unlocked: m.totalTasksCompleted >= 1, progress: m.totalTasksCompleted };
    case "tasks_10":
      return { unlocked: m.totalTasksCompleted >= 10, progress: m.totalTasksCompleted };
    case "tasks_50":
      return { unlocked: m.totalTasksCompleted >= 50, progress: m.totalTasksCompleted };
    case "tasks_100":
      return { unlocked: m.totalTasksCompleted >= 100, progress: m.totalTasksCompleted };
    case "tasks_500":
      return { unlocked: m.totalTasksCompleted >= 500, progress: m.totalTasksCompleted };

    // Constância
    case "streak_3":
      return {
        unlocked: m.achievementLongestStreak >= 3,
        progress: m.achievementLongestStreak,
      };
    case "streak_7":
      return {
        unlocked: m.achievementLongestStreak >= 7,
        progress: m.achievementLongestStreak,
      };
    case "streak_14":
      return {
        unlocked: m.achievementLongestStreak >= 14,
        progress: m.achievementLongestStreak,
      };
    case "streak_30":
      return {
        unlocked: m.achievementLongestStreak >= 30,
        progress: m.achievementLongestStreak,
      };
    case "streak_100":
      return {
        unlocked: m.achievementLongestStreak >= 100,
        progress: m.achievementLongestStreak,
      };
    case "phoenix":
      return { unlocked: m.phoenixEligible, progress: m.phoenixEligible ? 1 : 0 };
    case "active_days_30":
      return { unlocked: m.activeDays >= 30, progress: m.activeDays };

    // Nível
    case "level_2":
      return { unlocked: m.level >= 2, progress: m.level };
    case "level_5":
      return { unlocked: m.level >= 5, progress: m.level };
    case "level_10":
      return { unlocked: m.level >= 10, progress: m.level };
    case "level_25":
      return { unlocked: m.level >= 25, progress: m.level };

    // Produtividade
    case "early_bird":
      return { unlocked: m.earlyBird, progress: m.earlyBird ? 1 : 0 };
    case "night_owl":
      return { unlocked: m.nightOwl, progress: m.nightOwl ? 1 : 0 };
    case "combo_5":
      return { unlocked: m.maxTasksSingleDay >= 5, progress: m.maxTasksSingleDay };
    case "perfect_day":
      return {
        unlocked:
          m.completedTodayCount >= 3 && m.pendingDueTodayOrOverdueCount === 0,
        progress:
          m.pendingDueTodayOrOverdueCount === 0
            ? Math.min(m.completedTodayCount, 3)
            : 0,
      };
    case "on_time_10":
      return { unlocked: m.onTimeCount >= 10, progress: m.onTimeCount };
    case "firefighter":
      return {
        unlocked: m.urgentCompletedCount >= 10,
        progress: m.urgentCompletedCount,
      };
    case "redemption":
      return { unlocked: m.redemption, progress: m.redemption ? 1 : 0 };
    case "clean_slate": {
      const ok = m.peakOverdueTasks >= 5 && m.currentOverdueCount === 0;
      return { unlocked: ok, progress: ok ? 1 : 0 };
    }
    case "planner":
      return { unlocked: m.plannerCount >= 5, progress: m.plannerCount };

    // Backlog
    case "backlog_goal_done":
      return {
        unlocked: m.backlogCompletedCount >= 1,
        progress: m.backlogCompletedCount,
      };

    // Semanais
    case "weekly_goal_1":
      return {
        unlocked: m.weeklyCompletedCount >= 1,
        progress: m.weeklyCompletedCount,
      };
    case "weekly_goal_8":
      return {
        unlocked: m.distinctWeeklyCompletedWeeks >= 8,
        progress: m.distinctWeeklyCompletedWeeks,
      };

    // IA
    case "ai_first":
      return { unlocked: m.totalAiQueries >= 1, progress: m.totalAiQueries };
    case "ai_10":
      return { unlocked: m.totalAiQueries >= 10, progress: m.totalAiQueries };

    // Loja
    case "shop_first":
      return {
        unlocked: m.totalShopPurchases >= 1,
        progress: m.totalShopPurchases,
      };
    case "shop_spend_500":
      return { unlocked: m.totalCoinsSpent >= 500, progress: m.totalCoinsSpent };

    // Secretas
    case "new_year":
      return { unlocked: m.newYear, progress: m.newYear ? 1 : 0 };
    case "friday_13":
      return { unlocked: m.friday13, progress: m.friday13 ? 1 : 0 };
    case "midnight":
      return { unlocked: m.midnight, progress: m.midnight ? 1 : 0 };

    default:
      return { unlocked: false, progress: 0 };
  }
}

export type CatalogAchievementRecord = {
  id: string;
  code: string;
  name: string;
  description: string;
  category: string;
  icon: string;
  color: string | null;
  rarity: string;
  target: number;
  xpReward: number;
  coinReward?: number;
};

export type AchievementInsertInput = {
  achievementId: string;
  code: string;
  progressSnapshot: number;
};

export type AchievementSyncTxStore = {
  loadMetrics: (userId: number) => Promise<UserAchievementMetrics | null>;
  getActiveCatalog: () => Promise<CatalogAchievementRecord[]>;
  getUnlockedAchievementIds: (userId: number) => Promise<Set<string>>;
  updatePeakOverdue?: (userId: number, peak: number) => Promise<void>;
  /**
   * Deve usar `ON CONFLICT ("id_usuario", "achievement_id") DO NOTHING RETURNING`
   * e retornar apenas os `achievementId`s efetivamente inseridos nesta chamada.
   */
  insertAchievementsOnConflictDoNothing: (
    userId: number,
    items: AchievementInsertInput[],
    unlockedAt: Date,
  ) => Promise<string[]>;
  incrementXpAndUpdateLevel: (
    userId: number,
    xpIncrement: number,
  ) => Promise<{ xpPoints: number; level: number }>;
  creditAchievementCoins?: (
    userId: number,
    items: Array<{
      achievementId: string;
      code: string;
      name: string;
      coinReward: number;
    }>,
  ) => Promise<void>;
};

export type AchievementSyncStore = {
  withUserLock: <T>(
    userId: number,
    fn: (tx: AchievementSyncTxStore) => Promise<T>,
  ) => Promise<T>;
};

export type AchievementSyncResult = {
  unlockedAchievements: UnlockedAchievement[];
  newlyUnlockedThemes: ThemeCatalogEntry[];
};

export async function runAchievementSync(
  store: AchievementSyncStore,
  userId: number,
  options: { grantXp?: boolean; now?: Date } = {},
): Promise<AchievementSyncResult> {
  return store.withUserLock(userId, async (tx) => {
    const [metrics, catalog, alreadyUnlocked] = await Promise.all([
      tx.loadMetrics(userId),
      tx.getActiveCatalog(),
      tx.getUnlockedAchievementIds(userId),
    ]);

    if (!metrics) {
      return { unlockedAchievements: [], newlyUnlockedThemes: [] };
    }

    if (
      tx.updatePeakOverdue &&
      metrics.peakOverdueTasks > metrics.previousPeakOverdueTasks
    ) {
      await tx.updatePeakOverdue(userId, metrics.peakOverdueTasks);
    }

    const unlockedResults: UnlockedAchievement[] = [];
    const newlyUnlockedThemes: ThemeCatalogEntry[] = [];
    let workingMetrics = metrics;

    const envDisabled =
      typeof process !== "undefined" &&
      process.env?.ACHIEVEMENTS_DISABLE_XP === "true";
    const xpAllowed =
      (options.grantXp ?? true) &&
      workingMetrics.achievementsXpEnabled &&
      !envDisabled;

    // Até 2 passagens para capturar conquistas de nível desbloqueadas por XP de conquista
    for (let pass = 0; pass < 2; pass += 1) {
      const qualifying = catalog.filter((a) => {
        if (alreadyUnlocked.has(a.id)) return false;
        return evaluateAchievementCode(a.code, workingMetrics).unlocked;
      });

      if (qualifying.length === 0) break;

      const unlockedAt = options.now ?? new Date();
      const insertedIds = await tx.insertAchievementsOnConflictDoNothing(
        userId,
        qualifying.map((a) => ({
          achievementId: a.id,
          code: a.code,
          progressSnapshot: a.target,
        })),
        unlockedAt,
      );

      const insertedIdSet = new Set(insertedIds);
      const actuallyInserted = qualifying.filter((a) => insertedIdSet.has(a.id));

      for (const a of qualifying) {
        alreadyUnlocked.add(a.id);
      }

      if (actuallyInserted.length === 0) break;

      const coinsAllowed = options.grantXp ?? true;

      for (const a of actuallyInserted) {
        unlockedResults.push({
          id: a.id,
          code: a.code,
          name: a.name,
          title: a.name,
          description: a.description,
          category: a.category as AchievementCategory,
          icon: a.icon as AchievementIcon,
          color: a.color,
          rarity: a.rarity as AchievementRarity,
          xpReward: xpAllowed ? a.xpReward : 0,
          coinReward: coinsAllowed ? (a.coinReward ?? 0) : 0,
          unlockedAt: unlockedAt.toISOString(),
        });
      }

      if (coinsAllowed && tx.creditAchievementCoins) {
        const coinItems = actuallyInserted
          .filter((a) => (a.coinReward ?? 0) > 0)
          .map((a) => ({
            achievementId: a.id,
            code: a.code,
            name: a.name,
            coinReward: a.coinReward ?? 0,
          }));
        if (coinItems.length > 0) {
          await tx.creditAchievementCoins(userId, coinItems);
        }
      }

      const totalXpReward = actuallyInserted.reduce(
        (sum, a) => sum + (a.xpReward > 0 ? a.xpReward : 0),
        0,
      );

      if (!xpAllowed || totalXpReward <= 0) break;

      const updatedUser = await tx.incrementXpAndUpdateLevel(
        userId,
        totalXpReward,
      );
      const leveledUp = updatedUser.level > workingMetrics.level;
      const themesFromLevelUp = getNewlyUnlockedThemes(
        workingMetrics.level,
        updatedUser.level,
        workingMetrics.unlockedThemes,
      );
      newlyUnlockedThemes.push(...themesFromLevelUp);

      workingMetrics = {
        ...workingMetrics,
        xpPoints: updatedUser.xpPoints,
        level: updatedUser.level,
        unlockedThemes: [
          ...workingMetrics.unlockedThemes,
          ...themesFromLevelUp.map((theme) => theme.id),
        ],
      };

      if (!leveledUp) break;
    }

    return { unlockedAchievements: unlockedResults, newlyUnlockedThemes };
  });
}
