import { Flame, Sparkles, Trophy } from "lucide-react";

function getDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getActivityClass(xpEarned: number, protectedDay = false) {
  if (protectedDay) {
    return "bg-slate-600";
  }

  if (!xpEarned) {
    return "bg-[var(--subbackground)]";
  }

  if (xpEarned >= 40) return "bg-green-700";
  if (xpEarned >= 30) return "bg-green-600";
  if (xpEarned >= 20) return "bg-green-500";
  if (xpEarned >= 10) return "bg-green-400";

  return "bg-green-300";
}

function buildMonthCalendar(
  year: number,
  month: number,
  activityMap: Map<string, number>,
  activityProtectedMap: Map<string, boolean>,
) {
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = (firstDay.getDay() + 6) % 7;
  const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;

  const cells: Array<{
    dateKey: string | null;
    day: number | null;
    isCurrentMonth: boolean;
    xpEarned: number;
    protectedDay: boolean;
  }> = [];

  for (let index = 0; index < totalCells; index += 1) {
    const dayNumber = index - firstWeekday + 1;

    if (dayNumber < 1 || dayNumber > daysInMonth) {
      cells.push({
        dateKey: null,
        day: null,
        isCurrentMonth: false,
        xpEarned: 0,
        protectedDay: false,
      });
      continue;
    }

    const currentDate = new Date(year, month, dayNumber);
    const dateKey = getDateKey(currentDate);
    const xpEarned = activityMap.get(dateKey) ?? 0;
    const protectedDay = activityProtectedMap.get(dateKey) ?? false;

    cells.push({
      dateKey,
      day: dayNumber,
      isCurrentMonth: true,
      xpEarned,
      protectedDay,
    });
  }

  return cells;
}

export type AtividadeTabProps = {
  streakCount: number;
  longestStreak: number;
  historyRecords: Array<{
    activityDate: Date;
    xpEarned: number;
    protected: boolean;
  }>;
};

export function AtividadeTab({
  streakCount,
  longestStreak,
  historyRecords,
}: AtividadeTabProps) {
  const activityMap = new Map<string, number>();
  const activityProtectedMap = new Map<string, boolean>();
  historyRecords.forEach((record) => {
    const normalizedDate = getDateKey(record.activityDate);
    activityMap.set(
      normalizedDate,
      (activityMap.get(normalizedDate) ?? 0) + record.xpEarned,
    );
    if (record.protected) {
      activityProtectedMap.set(normalizedDate, true);
    }
  });

  const totalActiveDays = historyRecords.length;
  const lastActivity = historyRecords.at(-1)?.activityDate;
  const currentYear = new Date().getFullYear();

  const monthNames = [
    "Jan",
    "Fev",
    "Mar",
    "Abr",
    "Mai",
    "Jun",
    "Jul",
    "Ago",
    "Set",
    "Out",
    "Nov",
    "Dez",
  ];
  const weekdayLabels = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

  return (
    <div className="flex flex-col gap-6">
      {/* Stat cards */}
      <section className="grid gap-4 md:grid-cols-3">
        <article className="rounded-[24px] border border-[var(--subbackground)] bg-[var(--bgcard)] p-4 shadow-sm">
          <div className="flex items-center gap-2 text-[var(--subText)]">
            <Flame className="h-5 w-5 text-orange-500" />
            Streak atual
          </div>
          <p className="mt-3 text-3xl font-black text-[var(--text)]">
            {streakCount} dias
          </p>
        </article>
        <article className="rounded-[24px] border border-[var(--subbackground)] bg-[var(--bgcard)] p-4 shadow-sm">
          <div className="flex items-center gap-2 text-[var(--subText)]">
            <Sparkles className="h-5 w-5 text-[var(--primary)]" />
            Melhor streak
          </div>
          <p className="mt-3 text-3xl font-black text-[var(--text)]">
            {longestStreak} dias
          </p>
        </article>
        <article className="rounded-[24px] border border-[var(--subbackground)] bg-[var(--bgcard)] p-4 shadow-sm">
          <div className="flex items-center gap-2 text-[var(--subText)]">
            <Trophy className="h-5 w-5 text-emerald-500" />
            Dias ativos
          </div>
          <p className="mt-3 text-3xl font-black text-[var(--text)]">
            {totalActiveDays}
          </p>
          <p className="mt-1 text-sm text-[var(--subText)]">
            {lastActivity
              ? `Última atividade: ${lastActivity.toLocaleDateString("pt-BR")}`
              : "Nenhuma atividade registrada ainda"}
          </p>
        </article>
      </section>

      {/* Heatmap */}
      <section className="rounded-[28px] border border-[var(--subbackground)] bg-[var(--bgcard)] p-4 shadow-sm sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[var(--text)]">
              Mapa de calor de {currentYear}
            </h2>
            <p className="text-sm text-[var(--subText)]">
              Blocos mais escuros indicam dias com mais XP acumulado.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-[var(--subText)]">
            <span className="h-3 w-3 rounded-sm bg-[var(--subbackground)]" />
            <span>Sem atividade</span>
            <span className="h-3 w-3 rounded-sm bg-green-300" />
            <span className="h-3 w-3 rounded-sm bg-green-500" />
            <span className="h-3 w-3 rounded-sm bg-green-700" />
          </div>
        </div>

        <div className="space-y-5">
          {Array.from({ length: 12 }, (_, monthIndex) => {
            const monthCells = buildMonthCalendar(
              currentYear,
              monthIndex,
              activityMap,
              activityProtectedMap,
            );
            const weekRows = [] as Array<
              Array<{
                dateKey: string | null;
                day: number | null;
                isCurrentMonth: boolean;
                xpEarned: number;
                protectedDay: boolean;
              }>
            >;

            for (let row = 0; row < monthCells.length / 7; row += 1) {
              weekRows.push(monthCells.slice(row * 7, row * 7 + 7));
            }

            return (
              <div key={monthIndex}>
                <p className="mb-2 text-sm font-semibold text-[var(--subText)]">
                  {monthNames[monthIndex]}
                </p>
                <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                  {weekdayLabels.map((label) => (
                    <div
                      key={`${monthIndex}-${label}`}
                      className="text-center text-[10px] font-medium uppercase tracking-[0.2em] text-[var(--subText)]"
                    >
                      {label}
                    </div>
                  ))}
                </div>
                <div className="mt-2 grid grid-cols-7 gap-1.5 sm:gap-2">
                  {weekRows.flat().map((cell, index) => (
                    <div
                      key={`${monthIndex}-${index}`}
                      className={`h-3 w-3 rounded-[4px] sm:h-4 sm:w-4 ${cell.dateKey ? getActivityClass(cell.xpEarned, cell.protectedDay) : "bg-transparent"}`}
                      title={
                        cell.dateKey
                          ? `${cell.dateKey} · ${cell.xpEarned} XP`
                          : undefined
                      }
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
