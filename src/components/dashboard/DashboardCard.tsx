import Link from "next/link";
import { ChevronRight } from "lucide-react";

interface DashboardCardProps {
  title: string;
  description?: string;
  action?: { label: string; href: string };
  className?: string;
  children: React.ReactNode;
}

/**
 * Moldura padrão das seções do dashboard. Cada seção (v1 e futuras da v2:
 * heatmap, backlog parado, agenda do dia, metas semanais...) é um
 * DashboardCard independente dentro do grid da página.
 */
export default function DashboardCard({
  title,
  description,
  action,
  className = "",
  children,
}: DashboardCardProps) {
  return (
    <section
      aria-label={title}
      className={`flex min-w-0 flex-col rounded-[28px] border border-[var(--subbackground)] bg-[var(--bgcard)] p-5 shadow-sm sm:p-6 ${className}`}
    >
      <header className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-[var(--text)]">{title}</h2>
          {description && (
            <p className="mt-0.5 text-sm text-[var(--subText)]">{description}</p>
          )}
        </div>
        {action && (
          <Link
            href={action.href}
            className="inline-flex flex-shrink-0 items-center gap-0.5 rounded-full px-2 py-1 text-sm font-semibold text-[var(--primary)] transition hover:bg-[var(--subbackground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
          >
            {action.label}
            <ChevronRight className="h-4 w-4" aria-hidden />
          </Link>
        )}
      </header>
      <div className="min-w-0 flex-1">{children}</div>
    </section>
  );
}
