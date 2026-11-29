"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";

export function TabBar() {
  const params = useSearchParams();
  const tab = params.get("tab") ?? "conquistas";

  return (
    <div className="flex gap-1 rounded-2xl border border-[var(--subbackground)] bg-[var(--bgcard)] p-1">
      <Link
        href="?tab=conquistas"
        className={`flex-1 rounded-xl px-4 py-2 text-center text-sm font-semibold transition-colors ${
          tab === "conquistas"
            ? "bg-[var(--subbackground)] text-[var(--text)]"
            : "text-[var(--subText)] hover:text-[var(--text)]"
        }`}
      >
        🏆 Conquistas
      </Link>
      <Link
        href="?tab=atividade"
        className={`flex-1 rounded-xl px-4 py-2 text-center text-sm font-semibold transition-colors ${
          tab === "atividade"
            ? "bg-[var(--subbackground)] text-[var(--text)]"
            : "text-[var(--subText)] hover:text-[var(--text)]"
        }`}
      >
        📅 Atividade
      </Link>
    </div>
  );
}
