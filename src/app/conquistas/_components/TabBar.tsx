"use client";

export type ConquistasTabKey = "conquistas" | "atividade";

interface TabBarProps {
  activeTab: ConquistasTabKey;
  onTabChange: (tab: ConquistasTabKey) => void;
}

export function TabBar({ activeTab, onTabChange }: TabBarProps) {
  return (
    <div
      role="tablist"
      aria-label="Seções de conquistas"
      className="flex gap-1 rounded-2xl border border-[var(--subbackground)] bg-[var(--bgcard)] p-1"
    >
      <button
        type="button"
        role="tab"
        id="tab-conquistas"
        aria-selected={activeTab === "conquistas"}
        aria-controls="panel-conquistas"
        onClick={() => onTabChange("conquistas")}
        className={`flex-1 rounded-xl px-4 py-2 text-center text-sm font-semibold transition-colors motion-reduce:transition-none cursor-pointer ${
          activeTab === "conquistas"
            ? "bg-[var(--subbackground)] text-[var(--text)]"
            : "text-[var(--subText)] hover:text-[var(--text)]"
        }`}
      >
        🏆 Conquistas
      </button>
      <button
        type="button"
        role="tab"
        id="tab-atividade"
        aria-selected={activeTab === "atividade"}
        aria-controls="panel-atividade"
        onClick={() => onTabChange("atividade")}
        className={`flex-1 rounded-xl px-4 py-2 text-center text-sm font-semibold transition-colors motion-reduce:transition-none cursor-pointer ${
          activeTab === "atividade"
            ? "bg-[var(--subbackground)] text-[var(--text)]"
            : "text-[var(--subText)] hover:text-[var(--text)]"
        }`}
      >
        📅 Atividade
      </button>
    </div>
  );
}
