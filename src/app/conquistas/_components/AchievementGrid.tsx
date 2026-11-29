"use client";

import { useMemo, useState } from "react";
import { Lock, Search, X } from "lucide-react";
import AchievementIcon from "@/components/AchievementIcon";
import {
  ACHIEVEMENT_CATEGORIES,
  ACHIEVEMENT_CATEGORY_LABELS,
  ACHIEVEMENT_RARITIES,
  ACHIEVEMENT_RARITY_LABELS,
  type AchievementCategory,
  type AchievementRarity,
} from "@/lib/achievements-catalog";
import type { AchievementCatalogWithStatus } from "@/lib/achievements";

const RARITY_COLORS: Record<AchievementRarity, string> = {
  comum: "border-slate-400/40 bg-slate-500/10 text-slate-300",
  rara: "border-sky-400/40 bg-sky-500/10 text-sky-400",
  epica: "border-purple-500/40 bg-purple-500/10 text-purple-400",
  lendaria: "border-amber-400/40 bg-amber-500/10 text-amber-400",
};

type StatusFilter = "all" | "unlocked" | "locked";

export type AchievementGridProps = {
  achievements: AchievementCatalogWithStatus[];
  totalXpEarned: number;
};

export function AchievementGrid({
  achievements,
  totalXpEarned,
}: AchievementGridProps) {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<
    AchievementCategory | "all"
  >("all");
  const [rarityFilter, setRarityFilter] = useState<AchievementRarity | "all">(
    "all",
  );
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [seenIds, setSeenIds] = useState<Set<string>>(() => new Set());

  const unlocked = useMemo(
    () => achievements.filter((a) => a.isUnlocked),
    [achievements],
  );
  const total = achievements.length;
  const unlockedCount = unlocked.length;
  const overallPercent = total > 0 ? Math.round((unlockedCount / total) * 100) : 0;

  const rarityCount = useMemo(() => {
    const counts: Record<AchievementRarity, number> = {
      comum: 0,
      rara: 0,
      epica: 0,
      lendaria: 0,
    };
    unlocked.forEach((a) => {
      counts[a.rarity] += 1;
    });
    return counts;
  }, [unlocked]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return achievements.filter((a) => {
      if (categoryFilter !== "all" && a.category !== categoryFilter) {
        return false;
      }
      if (rarityFilter !== "all" && a.rarity !== rarityFilter) {
        return false;
      }
      if (statusFilter === "unlocked" && !a.isUnlocked) return false;
      if (statusFilter === "locked" && a.isUnlocked) return false;
      if (q) {
        const matchesName = a.name.toLowerCase().includes(q);
        const matchesDesc = a.description.toLowerCase().includes(q);
        if (!matchesName && !matchesDesc) return false;
      }
      return true;
    });
  }, [achievements, categoryFilter, rarityFilter, search, statusFilter]);

  const byCategory = useMemo(() => {
    const grouped = new Map<
      AchievementCategory,
      AchievementCatalogWithStatus[]
    >();
    for (const cat of ACHIEVEMENT_CATEGORIES) {
      grouped.set(cat, []);
    }
    filtered.forEach((a) => {
      grouped.get(a.category)?.push(a);
    });
    return grouped;
  }, [filtered]);

  const hasActiveFilters =
    search.trim() !== "" ||
    categoryFilter !== "all" ||
    rarityFilter !== "all" ||
    statusFilter !== "all";

  function handleMarkCardSeen(achievement: AchievementCatalogWithStatus) {
    if (!achievement.isNew || seenIds.has(achievement.id)) return;
    setSeenIds((prev) => new Set(prev).add(achievement.id));
    fetch("/api/achievements/seen", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ achievementId: achievement.id }),
    }).catch(() => {});
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Stats bar */}
      <div className="flex flex-col gap-3 rounded-[24px] border border-[var(--subbackground)] bg-[var(--bgcard)] p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-base font-bold text-[var(--text)]">
              {unlockedCount} de {total} desbloqueadas ({overallPercent}%)
            </span>
            <span className="hidden text-[var(--subText)] sm:inline">·</span>
            <div className="flex flex-wrap gap-2 text-xs font-semibold">
              <span className="text-slate-400">
                {rarityCount.comum} Comuns
              </span>
              <span className="text-[var(--subText)]">•</span>
              <span className="text-sky-400">{rarityCount.rara} Raras</span>
              <span className="text-[var(--subText)]">•</span>
              <span className="text-purple-400">
                {rarityCount.epica} Épicas
              </span>
              <span className="text-[var(--subText)]">•</span>
              <span className="text-amber-400">
                {rarityCount.lendaria} Lendárias
              </span>
            </div>
          </div>

          <span className="rounded-full bg-[var(--primary)]/15 px-3 py-1 text-sm font-bold text-[var(--primary)]">
            {totalXpEarned} XP conquistados
          </span>
        </div>

        <div className="h-2.5 overflow-hidden rounded-full bg-[var(--subbackground)]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[var(--primary)] to-[var(--secondary)] transition-all duration-500"
            style={{ width: `${overallPercent}%` }}
          />
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex flex-col gap-3 rounded-[24px] border border-[var(--subbackground)] bg-[var(--bgcard)] p-4 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--subText)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar conquistas por nome ou descrição..."
              className="w-full rounded-xl border border-[var(--subbackground)] bg-[var(--background)] py-2 pl-9 pr-9 text-sm text-[var(--text)] placeholder:text-[var(--subText)] focus:border-[var(--primary)] focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--subText)] hover:text-[var(--text)]"
                aria-label="Limpar busca"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              aria-label="Filtrar por status"
              className="rounded-xl border border-[var(--subbackground)] bg-[var(--background)] px-3 py-2 text-xs font-semibold text-[var(--text)] focus:border-[var(--primary)] focus:outline-none"
            >
              <option value="all">Todas</option>
              <option value="unlocked">Desbloqueadas</option>
              <option value="locked">Bloqueadas</option>
            </select>

            <select
              value={rarityFilter}
              onChange={(e) =>
                setRarityFilter(e.target.value as AchievementRarity | "all")
              }
              aria-label="Filtrar por raridade"
              className="rounded-xl border border-[var(--subbackground)] bg-[var(--background)] px-3 py-2 text-xs font-semibold text-[var(--text)] focus:border-[var(--primary)] focus:outline-none"
            >
              <option value="all">Todas raridades</option>
              {ACHIEVEMENT_RARITIES.map((rarity) => (
                <option key={rarity} value={rarity}>
                  {ACHIEVEMENT_RARITY_LABELS[rarity]}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setCategoryFilter("all");
                  setRarityFilter("all");
                  setStatusFilter("all");
                }}
                className="rounded-xl bg-[var(--subbackground)] px-3 py-2 text-xs font-semibold text-[var(--subText)] hover:text-[var(--text)]"
              >
                Limpar filtros
              </button>
            )}
          </div>
        </div>

        {/* Category pills */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter("all")}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
              categoryFilter === "all"
                ? "bg-[var(--primary)] text-white"
                : "bg-[var(--subbackground)] text-[var(--subText)] hover:text-[var(--text)]"
            }`}
          >
            Todas ({total})
          </button>
          {ACHIEVEMENT_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                categoryFilter === cat
                  ? "bg-[var(--primary)] text-white"
                  : "bg-[var(--subbackground)] text-[var(--subText)] hover:text-[var(--text)]"
              }`}
            >
              {ACHIEVEMENT_CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>
      </div>

      {/* Empty filter state */}
      {filtered.length === 0 ? (
        <div className="rounded-[24px] border border-[var(--subbackground)] bg-[var(--bgcard)] p-10 text-center">
          <p className="text-base font-bold text-[var(--text)]">
            Nenhuma conquista encontrada
          </p>
          <p className="mt-1 text-sm text-[var(--subText)]">
            Ajuste os filtros ou a busca para ver outras conquistas.
          </p>
        </div>
      ) : (
        /* Category groups */
        ACHIEVEMENT_CATEGORIES.map((cat) => {
          const items = byCategory.get(cat) ?? [];
          if (items.length === 0) return null;

          return (
            <section key={cat} className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-[var(--text)]">
                {ACHIEVEMENT_CATEGORY_LABELS[cat]}
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {items.map((achievement) => {
                  const isUnlocked = achievement.isUnlocked;
                  const isNew =
                    achievement.isNew && !seenIds.has(achievement.id);
                  const showProgress =
                    !isUnlocked &&
                    !(achievement.isSecret && !isUnlocked) &&
                    achievement.target > 1;
                  const progressPct =
                    achievement.target > 0
                      ? Math.min(
                          100,
                          Math.round(
                            (achievement.progress / achievement.target) * 100,
                          ),
                        )
                      : 0;
                  const rarityColorClass = RARITY_COLORS[achievement.rarity];

                  return (
                    <article
                      key={achievement.id}
                      onClick={() => handleMarkCardSeen(achievement)}
                      className={`relative flex flex-col justify-between gap-3 rounded-[20px] border bg-[var(--bgcard)] p-4 shadow-sm transition ${
                        isNew
                          ? "cursor-pointer border-yellow-400/60"
                          : "border-[var(--subbackground)]"
                      } ${!isUnlocked ? "opacity-65" : ""}`}
                    >
                      <div className="flex flex-col gap-2">
                        {isNew && (
                          <span className="absolute right-3 top-3 rounded-full bg-yellow-400 px-2 py-0.5 text-[10px] font-bold text-black">
                            Nova!
                          </span>
                        )}

                        <div className="relative w-fit">
                          <AchievementIcon
                            icon={achievement.icon}
                            locked={!isUnlocked}
                          />
                          {!isUnlocked && (
                            <div className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--bgcard)]">
                              <Lock className="h-2.5 w-2.5 text-[var(--subText)]" />
                            </div>
                          )}
                        </div>

                        <p className="text-sm font-bold leading-tight text-[var(--text)]">
                          {achievement.name}
                        </p>

                        <p className="text-xs leading-relaxed text-[var(--subText)]">
                          {achievement.description}
                        </p>
                      </div>

                      <div className="flex flex-col gap-2">
                        {showProgress && (
                          <div>
                            <div className="mb-1 flex items-center justify-between text-[10px] font-semibold text-[var(--subText)]">
                              <span>Progresso</span>
                              <span>
                                {achievement.progress} / {achievement.target}
                              </span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-[var(--subbackground)]">
                              <div
                                className="h-full rounded-full bg-[var(--primary)] transition-all"
                                style={{ width: `${progressPct}%` }}
                              />
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`w-fit rounded-full border px-2 py-0.5 text-[10px] font-semibold ${rarityColorClass}`}
                          >
                            {ACHIEVEMENT_RARITY_LABELS[achievement.rarity]}
                          </span>

                          {isUnlocked && achievement.xpReward > 0 && (
                            <span className="w-fit rounded-full bg-[var(--primary)]/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--primary)]">
                              +{achievement.xpReward} XP
                            </span>
                          )}
                        </div>

                        {isUnlocked && achievement.unlockedAt && (
                          <p className="text-[10px] text-[var(--subText)]">
                            Desbloqueada em{" "}
                            {new Date(
                              achievement.unlockedAt,
                            ).toLocaleDateString("pt-BR")}
                          </p>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
