import Link from "next/link";
import { CalendarClock } from "lucide-react";
import type { DashboardSummary } from "@/lib/dashboard";
import DashboardCard from "./DashboardCard";
import { PRIORITY_COLORS, dueLabel } from "./format";

interface UpcomingTasksProps {
  tasks: DashboardSummary["upcomingTasks"];
  today: string;
  className?: string;
}

export default function UpcomingTasks({ tasks, today, className }: UpcomingTasksProps) {
  return (
    <DashboardCard
      title="Próximas tarefas"
      description="Prazos mais próximos primeiro"
      action={{ label: "Ver todas", href: "/tasks" }}
      className={className}
    >
      {tasks.length === 0 ? (
        <div className="flex flex-col items-center py-6 text-center">
          <CalendarClock className="mb-2 h-10 w-10 text-[var(--subText)]" aria-hidden />
          <p className="text-sm text-[var(--subText)]">
            Nenhuma tarefa pendente. Aproveite!
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {tasks.map((task) => {
            const label = dueLabel(task.dueDate, today);
            const isToday = task.dueDate === today;

            return (
              <li key={task.id}>
                <Link
                  href="/tasks"
                  className="flex min-w-0 items-center gap-3 rounded-2xl border border-[var(--subbackground)] bg-[var(--background)] px-4 py-3 transition hover:border-[var(--primary)]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                >
                  <span
                    className={`h-2.5 w-2.5 flex-shrink-0 rounded-full ${PRIORITY_COLORS[task.priority]?.dot ?? "bg-[var(--primary)]"}`}
                    title={`Prioridade ${task.priority}`}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-[var(--text)]">
                      {task.title}
                    </span>
                    <span className="sr-only">Prioridade {task.priority}. </span>
                  </span>
                  <span
                    className={`flex-shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${
                      task.overdue
                        ? "bg-red-500 text-white"
                        : isToday
                          ? "bg-red-400 text-white"
                          : "bg-[var(--subbackground)] text-[var(--subText)]"
                    }`}
                  >
                    {label}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </DashboardCard>
  );
}
