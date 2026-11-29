import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarCheck,
  CheckCircle2,
  Flame,
  PartyPopper,
  Star,
  type LucideIcon,
} from "lucide-react";
import type { DashboardSummary } from "@/lib/dashboard";

interface KpiCardProps {
  icon: LucideIcon;
  iconClassName: string;
  label: string;
  value: React.ReactNode;
  footer?: React.ReactNode;
  tone?: "default" | "danger";
  href?: string;
  ariaLabel?: string;
}

function KpiCard({
  icon: Icon,
  iconClassName,
  label,
  value,
  footer,
  tone = "default",
  href,
  ariaLabel,
}: KpiCardProps) {
  const toneClasses =
    tone === "danger"
      ? "border-red-500/40 bg-red-500/10"
      : "border-[var(--subbackground)] bg-[var(--bgcard)]";

  const content = (
    <>
      <div className="flex items-center gap-2 text-sm font-semibold text-[var(--subText)]">
        <Icon className={`h-4 w-4 ${iconClassName}`} aria-hidden />
        {label}
      </div>
      <div
        className={`mt-2 text-3xl font-black ${tone === "danger" ? "text-red-500" : "text-[var(--text)]"}`}
      >
        {value}
      </div>
      {footer && <div className="mt-1 text-xs text-[var(--subText)]">{footer}</div>}
    </>
  );

  const base = `block rounded-[24px] border p-4 shadow-sm ${toneClasses}`;

  if (href) {
    return (
      <Link
        href={href}
        aria-label={ariaLabel}
        className={`${base} transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]`}
      >
        {content}
      </Link>
    );
  }

  return <article className={base}>{content}</article>;
}

function WeekChange({ week }: { week: DashboardSummary["kpis"]["week"] }) {
  if (week.changePercent === null) {
    return (
      <span>
        {week.completed > 0
          ? "Sem registros no mesmo período da semana passada"
          : "vs. mesmo período da semana passada"}
      </span>
    );
  }

  const up = week.changePercent >= 0;
  const Arrow = up ? ArrowUpRight : ArrowDownRight;

  return (
    <span className="inline-flex items-center gap-1">
      <span
        className={`inline-flex items-center font-bold ${up ? "text-green-500" : "text-red-500"}`}
      >
        <Arrow className="h-3.5 w-3.5" aria-hidden />
        {up ? "+" : ""}
        {week.changePercent}%
      </span>
      vs. semana passada ({week.previousPeriod})
    </span>
  );
}

export default function KpiCards({ summary }: { summary: DashboardSummary }) {
  const { kpis, gamification } = summary;
  const hasOverdue = kpis.overdue > 0;

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
      <KpiCard
        icon={CalendarCheck}
        iconClassName="text-[var(--primary)]"
        label="Hoje"
        value={
          <>
            {kpis.today.completed}
            <span className="text-lg font-bold text-[var(--subText)]">
              /{kpis.today.total}
            </span>
          </>
        }
        footer={kpis.today.total === 0 ? "Nada com prazo hoje" : "tarefas concluídas"}
      />
      <KpiCard
        icon={AlertTriangle}
        iconClassName={hasOverdue ? "text-red-500" : "text-[var(--subText)]"}
        label="Atrasadas"
        value={kpis.overdue}
        tone={hasOverdue ? "danger" : "default"}
        footer={
          hasOverdue ? (
            "Ver tarefas atrasadas →"
          ) : (
            <span className="inline-flex items-center gap-1">
              Tudo em dia
              <PartyPopper className="h-3.5 w-3.5 text-emerald-500" aria-hidden />
            </span>
          )
        }
        href={hasOverdue ? "/tasks?filtro=atrasadas" : undefined}
        ariaLabel={
          hasOverdue
            ? `${kpis.overdue} tarefas atrasadas. Ver na página de tarefas`
            : undefined
        }
      />
      <KpiCard
        icon={CheckCircle2}
        iconClassName="text-emerald-500"
        label="Na semana"
        value={kpis.week.completed}
        footer={<WeekChange week={kpis.week} />}
      />
      <KpiCard
        icon={Flame}
        iconClassName="text-orange-500"
        label="Streak"
        value={
          <>
            {gamification.streakCount}
            <span className="text-lg font-bold text-[var(--subText)]">
              {" "}
              {gamification.streakCount === 1 ? "dia" : "dias"}
            </span>
          </>
        }
        footer={`Recorde: ${gamification.longestStreak} dias`}
      />
      <article className="col-span-2 rounded-[24px] border border-[var(--subbackground)] bg-[var(--bgcard)] p-4 shadow-sm md:col-span-1">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--subText)]">
          <Star className="h-4 w-4 text-yellow-500" aria-hidden />
          Nível
        </div>
        <div className="mt-2 flex items-baseline justify-between gap-2">
          <span className="text-3xl font-black text-[var(--text)]">
            Nv. {gamification.level}
          </span>
          <span
            className="text-sm font-bold text-[var(--primary)]"
            title="O XP também é a moeda da loja"
          >
            {gamification.xpPoints} XP
          </span>
        </div>
        <div
          className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--subbackground)]"
          role="progressbar"
          aria-label="Progresso para o próximo nível"
          aria-valuemin={0}
          aria-valuemax={gamification.xpForNextLevel}
          aria-valuenow={gamification.xpInCurrentLevel}
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-[var(--primary)] to-[var(--secondary)]"
            style={{ width: `${gamification.progressPercent}%` }}
          />
        </div>
        <div className="mt-1 text-xs text-[var(--subText)]">
          {gamification.xpInCurrentLevel}/{gamification.xpForNextLevel} XP para o
          próximo nível
        </div>
      </article>
    </div>
  );
}
