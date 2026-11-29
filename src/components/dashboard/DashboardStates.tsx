import Link from "next/link";
import { AlertCircle, ClipboardList, Plus, RefreshCw } from "lucide-react";

function Block({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-[24px] bg-[var(--subbackground)]/70 ${className}`} />;
}

/** Skeleton que espelha o layout do dashboard */
export function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Carregando dashboard">
      <Block className="h-28 rounded-[28px]" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <Block key={i} className={`h-32 ${i === 4 ? "col-span-2 md:col-span-1" : ""}`} />
        ))}
      </div>
      <Block className="h-20 rounded-[28px]" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Block className="h-72 rounded-[28px] lg:col-span-2" />
        <Block className="h-72 rounded-[28px]" />
        <Block className="h-64 rounded-[28px] lg:col-span-2" />
        <Block className="h-64 rounded-[28px]" />
      </div>
    </div>
  );
}

export function DashboardError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center rounded-[28px] border border-red-500/30 bg-[var(--bgcard)] px-6 py-12 text-center shadow-sm"
    >
      <AlertCircle className="mb-3 h-12 w-12 text-red-500" aria-hidden />
      <h2 className="text-xl font-bold text-[var(--text)]">Ops, algo deu errado</h2>
      <p className="mt-1 max-w-md text-sm text-[var(--subText)]">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[var(--primary)] to-[var(--secondary)] px-5 py-2 text-sm font-bold text-white transition-all hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2"
      >
        <RefreshCw className="h-4 w-4" aria-hidden />
        Tentar novamente
      </button>
    </div>
  );
}

/** Usuário novo, sem nenhuma tarefa */
export function DashboardEmpty() {
  return (
    <div className="flex flex-col items-center rounded-[28px] border border-[var(--subbackground)] bg-[var(--bgcard)] px-6 py-14 text-center shadow-sm">
      <ClipboardList
        className="mb-4 h-16 w-16 text-[var(--primary)]"
        aria-hidden
      />
      <h2 className="mb-2 text-2xl font-bold gradient-text">Bora organizar sua vida!</h2>
      <p className="max-w-md text-[var(--subText)]">
        Seu painel ganha vida conforme você cria e conclui tarefas. Comece pela primeira
        e acompanhe aqui seu progresso, streak e conquistas.
      </p>
      <Link
        href="/tasks?nova=1"
        className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[var(--primary)] to-[var(--secondary)] px-6 py-2.5 text-sm font-bold text-white transition-all hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2"
      >
        <Plus className="h-4 w-4" aria-hidden />
        Criar minha primeira tarefa
      </Link>
    </div>
  );
}
