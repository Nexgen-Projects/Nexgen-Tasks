import { Flame } from "lucide-react";
import type { DashboardSummary } from "@/lib/dashboard";
import { pluralize } from "./format";

interface DashboardGreetingProps {
  name: string;
  summary: DashboardSummary;
}

function buildTagline(summary: DashboardSummary) {
  const { today, overdue } = summary.kpis;
  const remainingToday = today.total - today.completed;

  if (summary.isEmpty) return "Bora organizar sua vida? Comece criando sua primeira tarefa.";
  if (overdue > 0) {
    return `Você tem ${pluralize(overdue, "tarefa atrasada", "tarefas atrasadas")}. Que tal começar por ${overdue === 1 ? "ela" : "elas"}?`;
  }
  if (today.total > 0 && remainingToday === 0) return "Tudo concluído por hoje. Mandou bem!";
  if (remainingToday > 0) {
    return `Faltam ${pluralize(remainingToday, "tarefa", "tarefas")} para fechar o dia.`;
  }
  return "Nada com prazo para hoje. Que tal adiantar algo do backlog?";
}

export default function DashboardGreeting({ name, summary }: DashboardGreetingProps) {
  const streak = summary.gamification.streakCount;

  return (
    <div className="flex flex-col gap-4 rounded-[28px] border border-[var(--subbackground)] bg-[var(--bgcard)] p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-8">
      <div className="min-w-0">
        <h1 className="truncate text-2xl font-black text-[var(--text)] sm:text-3xl">
          Olá, <span className="gradient-text">{name}</span>!
        </h1>
        <p className="mt-1.5 text-sm text-[var(--subText)] sm:text-base">
          {buildTagline(summary)}
        </p>
      </div>
      <div
        className="inline-flex flex-shrink-0 items-center gap-2 self-start rounded-2xl bg-[var(--subbackground)] px-4 py-2.5 sm:self-auto"
        title={`Melhor streak: ${summary.gamification.longestStreak} dias`}
      >
        <Flame
          className={`h-5 w-5 ${streak > 0 ? "text-orange-500" : "text-[var(--subText)]"}`}
          aria-hidden
        />
        <span className="text-sm font-bold text-[var(--text)]">
          {streak > 0
            ? `${pluralize(streak, "dia", "dias")} de streak`
            : "Sem streak ativo"}
        </span>
      </div>
    </div>
  );
}
