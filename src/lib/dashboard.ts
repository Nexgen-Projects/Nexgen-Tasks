import { prisma } from "@/lib/prisma";
import { buildGamificationStats, type GamificationStats } from "@/lib/gamification";
import { getRecentAchievements, syncAchievements } from "@/lib/achievements";
import type { UnlockedAchievement } from "@/lib/achievements-catalog";
import {
  resolveStreakRecovery,
  toStreakRecoveryOffer,
  type StreakRecoveryOffer,
} from "@/lib/streak-recovery";
import { differenceInCalendarDaysUtc } from "@/lib/streak-utils";

// ---------- Tipos públicos (consumidos pelo cliente via `import type`) ----------

export const PRIORITIES = ["Urgente", "Alta", "Normal", "Baixa"] as const;
export type Priority = (typeof PRIORITIES)[number];

export type DashboardUpcomingTask = {
  id: string;
  title: string;
  priority: string;
  /** YYYY-MM-DD ou null */
  dueDate: string | null;
  overdue: boolean;
};

export type DashboardSummary = {
  timeZone: string;
  /** YYYY-MM-DD no fuso do usuário */
  today: string;
  user: { name: string | null };
  isEmpty: boolean;
  kpis: {
    today: { completed: number; total: number };
    overdue: number;
    week: {
      completed: number;
      /** Mesmo intervalo (seg → dia atual) da semana anterior */
      previousPeriod: number;
      /** Variação percentual; null quando o período anterior é 0 */
      changePercent: number | null;
    };
  };
  gamification: GamificationStats;
  /** Últimos 7 dias, do mais antigo para hoje */
  completedLast7Days: { date: string; count: number }[];
  /** Tarefas pendentes por prioridade */
  priorityDistribution: { priority: Priority; count: number }[];
  upcomingTasks: DashboardUpcomingTask[];
  achievements: {
    recent: UnlockedAchievement[];
    unlockedCount: number;
    totalCount: number;
    unseenCount: number;
  };
  /** Oferta de restauração da ofensiva; null quando não se aplica */
  streakRecovery: StreakRecoveryOffer | null;
};

// ---------- Datas com fuso horário ----------

const DEFAULT_TIME_ZONE = "America/Sao_Paulo";
const MS_PER_DAY = 86_400_000;

export function resolveTimeZone(candidate: string | null | undefined) {
  if (!candidate) return DEFAULT_TIME_ZONE;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: candidate });
    return candidate;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}

/** Data-calendário (YYYY-MM-DD) de um instante no fuso informado */
function dateKeyInTimeZone(date: Date, timeZone: string) {
  // en-CA formata como YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** Colunas @db.Date chegam como meia-noite UTC */
function dateOnlyKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function dateKeyToUtc(dateKey: string) {
  return new Date(`${dateKey}T00:00:00.000Z`);
}

function addDays(dateKey: string, days: number) {
  return dateOnlyKey(new Date(dateKeyToUtc(dateKey).getTime() + days * MS_PER_DAY));
}

/** Segunda-feira da semana do dia informado */
function startOfWeek(dateKey: string) {
  const weekday = dateKeyToUtc(dateKey).getUTCDay(); // 0 = domingo
  return addDays(dateKey, -((weekday + 6) % 7));
}

// ---------- Agregação ----------

const PRIORITY_RANK: Record<string, number> = {
  Urgente: 0,
  Alta: 1,
  Normal: 2,
  Baixa: 3,
};

const UPCOMING_LIMIT = 5;
const RECENT_ACHIEVEMENTS_LIMIT = 4;

export async function getDashboardSummary(
  userId: number,
  timeZoneInput: string | null,
): Promise<DashboardSummary | null> {
  const timeZone = resolveTimeZone(timeZoneInput);
  const today = dateKeyInTimeZone(new Date(), timeZone);
  const todayDate = dateKeyToUtc(today);
  const weekStart = startOfWeek(today);
  const daysIntoWeek = Math.round(
    (todayDate.getTime() - dateKeyToUtc(weekStart).getTime()) / MS_PER_DAY,
  );
  const previousWeekStart = addDays(weekStart, -7);
  const previousPeriodEnd = addDays(previousWeekStart, daysIntoWeek);
  const last7Start = addDays(today, -6);

  // Desbloqueia conquistas pendentes (backfill para quem já tinha progresso)
  await syncAchievements(userId).catch(() => []);

  // Janela de conclusões: começa 1 dia antes do mais antigo necessário para
  // cobrir qualquer deslocamento de fuso; o agrupamento fino é feito abaixo.
  const completionWindowStart = new Date(
    dateKeyToUtc(previousWeekStart < last7Start ? previousWeekStart : last7Start).getTime() -
      MS_PER_DAY,
  );

  const pendingWhere = {
    id_usuario: userId,
    estado_tarefa: { not: "Finalizada" },
  };

  const [
    usuario,
    totalTasks,
    overdue,
    dueToday,
    recentCompletions,
    priorityGroups,
    upcomingCandidates,
    recentAchievements,
    unlockedCount,
    totalCount,
    unseenCount,
  ] = await Promise.all([
    prisma.usuario.findUnique({
      where: { id_usuario: userId },
      select: {
        name: true,
        streakCount: true,
        longestStreak: true,
        xpPoints: true,
        level: true,
        coins: true,
        lastActiveDay: true,
        previousStreak: true,
        streakShields: true,
        streakFrozenUntil: true,
        timezone: true,
      },
    }),
    prisma.tarefa.count({ where: { id_usuario: userId } }),
    prisma.tarefa.count({
      where: { ...pendingWhere, data_prazo: { lt: todayDate } },
    }),
    prisma.tarefa.findMany({
      where: { id_usuario: userId, data_prazo: todayDate },
      select: { id_tarefa: true, estado_tarefa: true },
    }),
    prisma.tarefa.findMany({
      where: {
        id_usuario: userId,
        estado_tarefa: "Finalizada",
        data_conclusao: { gte: completionWindowStart },
      },
      select: { id_tarefa: true, data_conclusao: true },
    }),
    prisma.tarefa.groupBy({
      by: ["prioridade"],
      where: pendingWhere,
      _count: { _all: true },
    }),
    prisma.tarefa.findMany({
      where: pendingWhere,
      orderBy: [{ data_prazo: { sort: "asc", nulls: "last" } }, { ordem: "asc" }],
      take: 30,
      select: { id_tarefa: true, titulo: true, prioridade: true, data_prazo: true },
    }),
    getRecentAchievements(userId, RECENT_ACHIEVEMENTS_LIMIT),
    prisma.userAchievement.count({
      where: { userId, achievement: { isActive: true } },
    }),
    prisma.achievement.count({ where: { isActive: true } }),
    prisma.userAchievement.count({
      where: { userId, seenAt: null, achievement: { isActive: true } },
    }),
  ]);

  if (!usuario) return null;

  // Oferta de restauração da ofensiva: usa o fuso persistido do usuário (o
  // mesmo que o servidor usa para quebrar/restaurar) e não escreve nada.
  const recoveryTimezone = resolveTimeZone(usuario.timezone);
  const recoveryToday = dateKeyInTimeZone(new Date(), recoveryTimezone);
  const lastActiveDayKey = usuario.lastActiveDay
    ? dateOnlyKey(usuario.lastActiveDay)
    : null;
  let hasHistoryForMissedDay = false;
  if (
    lastActiveDayKey &&
    differenceInCalendarDaysUtc(lastActiveDayKey, recoveryToday) === 2
  ) {
    const missedDate = dateKeyToUtc(addDays(lastActiveDayKey, 1));
    const existing = await prisma.streakHistory.findUnique({
      where: { userId_activityDate: { userId, activityDate: missedDate } },
      select: { id: true },
    });
    hasHistoryForMissedDay = Boolean(existing);
  }
  const streakRecovery = toStreakRecoveryOffer(
    resolveStreakRecovery({
      todayKey: recoveryToday,
      lastActiveDayKey,
      streakCount: usuario.streakCount,
      previousStreak: usuario.previousStreak,
      hasHistoryForMissedDay,
      streakShields: usuario.streakShields,
      streakFrozenUntilKey: usuario.streakFrozenUntil
        ? dateOnlyKey(usuario.streakFrozenUntil)
        : null,
      coins: usuario.coins,
    }),
    usuario.coins,
  );

  // Conclusões por dia no fuso do usuário
  const completionsByDay = new Map<string, number>();
  const completedTodayIds = new Set<number>();
  for (const task of recentCompletions) {
    if (!task.data_conclusao) continue;
    const key = dateKeyInTimeZone(task.data_conclusao, timeZone);
    completionsByDay.set(key, (completionsByDay.get(key) ?? 0) + 1);
    if (key === today) completedTodayIds.add(task.id_tarefa);
  }

  const countBetween = (from: string, to: string) => {
    let total = 0;
    for (const [key, count] of completionsByDay) {
      if (key >= from && key <= to) total += count;
    }
    return total;
  };

  // "Hoje" = tarefas com prazo hoje ∪ tarefas concluídas hoje
  const todayTaskIds = new Set<number>(completedTodayIds);
  let todayCompleted = completedTodayIds.size;
  for (const task of dueToday) {
    if (todayTaskIds.has(task.id_tarefa)) continue;
    todayTaskIds.add(task.id_tarefa);
    if (task.estado_tarefa === "Finalizada") todayCompleted += 1;
  }

  const weekCompleted = countBetween(weekStart, today);
  const previousPeriod = countBetween(previousWeekStart, previousPeriodEnd);
  const changePercent =
    previousPeriod === 0
      ? null
      : Math.round(((weekCompleted - previousPeriod) / previousPeriod) * 100);

  const completedLast7Days = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(last7Start, index);
    return { date, count: completionsByDay.get(date) ?? 0 };
  });

  const priorityCounts = new Map(
    priorityGroups.map((g) => [g.prioridade, g._count._all]),
  );
  const priorityDistribution = PRIORITIES.map((priority) => ({
    priority,
    count: priorityCounts.get(priority) ?? 0,
  }));

  // Próximas: prazo mais próximo primeiro (atrasadas no topo), desempate por prioridade
  const upcomingTasks: DashboardUpcomingTask[] = upcomingCandidates
    .map((task) => {
      const dueDate = task.data_prazo ? dateOnlyKey(task.data_prazo) : null;
      return {
        id: String(task.id_tarefa),
        title: task.titulo,
        priority: task.prioridade,
        dueDate,
        overdue: dueDate !== null && dueDate < today,
      };
    })
    .sort((a, b) => {
      if (a.dueDate !== b.dueDate) {
        if (a.dueDate === null) return 1;
        if (b.dueDate === null) return -1;
        return a.dueDate < b.dueDate ? -1 : 1;
      }
      return (PRIORITY_RANK[a.priority] ?? 2) - (PRIORITY_RANK[b.priority] ?? 2);
    })
    .slice(0, UPCOMING_LIMIT);

  return {
    timeZone,
    today,
    user: { name: usuario.name },
    isEmpty: totalTasks === 0,
    kpis: {
      today: { completed: todayCompleted, total: todayTaskIds.size },
      overdue,
      week: { completed: weekCompleted, previousPeriod, changePercent },
    },
    gamification: buildGamificationStats(usuario),
    completedLast7Days,
    priorityDistribution,
    upcomingTasks,
    achievements: {
      recent: recentAchievements,
      unlockedCount,
      totalCount,
      unseenCount,
    },
    streakRecovery,
  };
}
