import type { DashboardSummary } from "@/lib/dashboard";
import DashboardCard from "./DashboardCard";
import { weekdayLong, weekdayShort } from "./format";

interface WeeklyCompletionChartProps {
  data: DashboardSummary["completedLast7Days"];
  today: string;
  className?: string;
}

/** Gráfico de barras sem dependências: 7 colunas com altura proporcional. */
export default function WeeklyCompletionChart({
  data,
  today,
  className,
}: WeeklyCompletionChartProps) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const total = data.reduce((sum, d) => sum + d.count, 0);
  const summaryLabel = data
    .map((d) => `${weekdayLong(d.date)}: ${d.count}`)
    .join("; ");

  return (
    <DashboardCard
      title="Concluídas nos últimos 7 dias"
      description={
        total > 0
          ? `${total} ${total === 1 ? "tarefa concluída" : "tarefas concluídas"} no período`
          : "Conclua tarefas para ver seu progresso aqui."
      }
      className={className}
    >
      <div
        role="img"
        aria-label={`Tarefas concluídas por dia. ${summaryLabel}`}
        className="grid h-48 grid-cols-7 items-end gap-1 sm:gap-3"
      >
        {data.map((day) => {
          const isToday = day.date === today;
          const heightPercent = (day.count / max) * 100;

          return (
            <div
              key={day.date}
              className="flex h-full min-w-0 flex-col items-center justify-end gap-1.5"
              title={`${weekdayLong(day.date)}: ${day.count}`}
            >
              <span
                className={`text-[10px] font-bold leading-none sm:text-xs ${day.count > 0 ? "text-[var(--text)]" : "text-[var(--subText)]"}`}
                aria-hidden
              >
                {day.count}
              </span>
              <div className="flex w-full max-w-12 flex-1 items-end rounded-xl bg-[var(--subbackground)]/50">
                <div
                  className={`w-full rounded-xl transition-all duration-500 ${
                    isToday
                      ? "bg-gradient-to-t from-[var(--primary)] to-[var(--secondary)]"
                      : "bg-[var(--primary)]/60"
                  }`}
                  style={{ height: day.count > 0 ? `${Math.max(heightPercent, 6)}%` : "0%" }}
                />
              </div>
              <span
                className={`w-full truncate text-center text-[10px] leading-none capitalize sm:text-xs ${isToday ? "font-bold text-[var(--primary)]" : "text-[var(--subText)]"}`}
                aria-hidden
              >
                {isToday ? "Hoje" : weekdayShort(day.date)}
              </span>
            </div>
          );
        })}
      </div>
    </DashboardCard>
  );
}
