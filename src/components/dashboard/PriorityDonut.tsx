import type { DashboardSummary } from "@/lib/dashboard";
import DashboardCard from "./DashboardCard";
import { PRIORITY_COLORS } from "./format";

interface PriorityDonutProps {
  data: DashboardSummary["priorityDistribution"];
  className?: string;
}

const RADIUS = 42;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const GAP = 1.5; // espaço entre fatias (em unidades do traço)

/** Donut em SVG puro: cada fatia é um círculo com stroke-dasharray. */
export default function PriorityDonut({ data, className }: PriorityDonutProps) {
  const total = data.reduce((sum, d) => sum + d.count, 0);
  const visible = data.filter((d) => d.count > 0);

  const slices = visible.map((d, index) => {
    const length = (d.count / total) * CIRCUMFERENCE;
    const offset = visible
      .slice(0, index)
      .reduce((sum, prev) => sum + (prev.count / total) * CIRCUMFERENCE, 0);
    return {
      ...d,
      dash: Math.max(length - (visible.length > 1 ? GAP : 0), 0.5),
      offset,
    };
  });

  return (
    <DashboardCard
      title="Pendentes por prioridade"
      description={total > 0 ? undefined : "Nenhuma tarefa pendente no momento."}
      className={className}
    >
      <div className="flex min-w-0 flex-col items-center gap-5 sm:flex-row lg:flex-col xl:flex-row">
        <svg
          viewBox="0 0 100 100"
          className="h-36 w-36 flex-shrink-0 -rotate-90"
          role="img"
          aria-label={`Distribuição de ${total} tarefas pendentes: ${data
            .map((d) => `${d.priority} ${d.count}`)
            .join(", ")}`}
        >
          <circle
            cx="50"
            cy="50"
            r={RADIUS}
            fill="none"
            stroke="var(--subbackground)"
            strokeWidth="12"
          />
          {slices.map((s) => (
            <circle
              key={s.priority}
              cx="50"
              cy="50"
              r={RADIUS}
              fill="none"
              stroke={PRIORITY_COLORS[s.priority]?.hex ?? "var(--primary)"}
              strokeWidth="12"
              strokeDasharray={`${s.dash} ${CIRCUMFERENCE - s.dash}`}
              strokeDashoffset={-s.offset}
            />
          ))}
          <text
            x="50"
            y="50"
            textAnchor="middle"
            dominantBaseline="central"
            className="rotate-90 fill-[var(--text)] text-[20px] font-black"
            style={{ transformOrigin: "50px 50px" }}
          >
            {total}
          </text>
        </svg>

        <ul className="w-full min-w-0 space-y-2">
          {data.map((d) => {
            const percent = total > 0 ? Math.round((d.count / total) * 100) : 0;
            return (
              <li key={d.priority} className="flex min-w-0 items-center justify-between gap-2 text-sm">
                <span className="flex min-w-0 items-center gap-2 text-[var(--text)]">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${PRIORITY_COLORS[d.priority]?.dot ?? "bg-[var(--primary)]"}`}
                    aria-hidden
                  />
                  <span className="truncate">{d.priority}</span>
                </span>
                <span className="shrink-0 whitespace-nowrap text-right font-semibold text-[var(--subText)]">
                  {d.count}
                  <span className="ml-1 text-xs">({percent}%)</span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </DashboardCard>
  );
}
