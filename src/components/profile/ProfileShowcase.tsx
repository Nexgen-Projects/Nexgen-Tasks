import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Coins,
  Flame,
  History,
  Mail,
  ShieldCheck,
  Sparkles,
  Trophy,
  User,
} from "lucide-react";
import AchievementIcon from "@/components/AchievementIcon";
import ThemeIcon from "@/components/ThemeIcon";
import {
  ACHIEVEMENT_RARITY_LABELS,
  type AchievementRarity,
} from "@/lib/achievements-catalog";
import {
  formatProfileDate,
  type FeaturedAchievement,
  type ProfileShowcaseStats,
} from "@/lib/profile-showcase";
import type { ThemeCatalogEntry } from "@/lib/themes";

const RARITY_DOT: Record<AchievementRarity, string> = {
  comum: "bg-slate-400",
  rara: "bg-sky-500",
  epica: "bg-purple-500",
  lendaria: "bg-amber-500",
};

export type ProfileShowcaseUser = {
  name: string;
  email?: string | null;
  image?: string | null;
  isAdmin?: boolean;
  isCredentials?: boolean | null;
};

export type ProfileShowcaseProps = {
  user: ProfileShowcaseUser;
  theme: ThemeCatalogEntry;
  stats: ProfileShowcaseStats;
  achievements: FeaturedAchievement[];
  timeZone: string;
  memberSince?: string | null;
  /** Dados privados (e-mail, ADMIN e extrato) só aparecem para o dono. */
  isOwner?: boolean;
  coinHistoryHref?: string | null;
};

export default function ProfileShowcase({
  user,
  theme,
  stats,
  achievements,
  timeZone,
  memberSince,
  isOwner = true,
  coinHistoryHref = "/loja/historico",
}: ProfileShowcaseProps) {
  const memberSinceLabel = formatProfileDate(memberSince, timeZone);
  const resolvedCoinHistoryHref = isOwner ? coinHistoryHref : null;

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-2xl bg-[var(--bgcard)] p-5 shadow-md sm:p-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 shrink-0 rounded-full bg-[var(--subbackground)] text-[var(--text)] flex items-center justify-center overflow-hidden">
            {user.image ? (
              <img
                src={user.image}
                alt={`Avatar de ${user.name}`}
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-8 h-8" aria-hidden />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="break-words text-xl font-bold text-[var(--text)]">
                {user.name}
              </h2>
              {isOwner && user.isAdmin && (
                <span className="inline-flex items-center gap-1 rounded-full border border-red-500/40 bg-[var(--subbackground)] px-2 py-0.5 text-[10px] font-bold text-[var(--text)]">
                  <ShieldCheck className="h-3 w-3 text-red-500" aria-hidden />
                  ADMIN
                </span>
              )}
            </div>

            {isOwner && user.email && (
              <p className="flex min-w-0 items-center gap-1.5 text-sm text-[var(--subText)]">
                <Mail className="h-4 w-4 shrink-0" aria-hidden />
                <span className="truncate">{user.email}</span>
              </p>
            )}

            {isOwner &&
              user.isCredentials !== null &&
              user.isCredentials !== undefined && (
                <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--subText)]">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  {user.isCredentials ? "Email e Senha" : "Conta Google"}
                </p>
              )}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-[var(--subbackground)] px-3 py-1 text-xs font-semibold text-[var(--text)]">
                <ThemeIcon
                  theme={theme.id}
                  className="h-3.5 w-3.5 shrink-0"
                />
                <span className="truncate">Tema ativo: {theme.name}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--subbackground)] px-3 py-1 text-xs font-semibold text-[var(--text)] tabular-nums">
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden />
                Nv. {stats.level}
              </span>
            </div>

            {isOwner && memberSinceLabel && (
              <p className="mt-2 flex items-center gap-1.5 text-xs text-[var(--subText)]">
                <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden />
                Membro desde {memberSinceLabel}
              </p>
            )}
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Metric
            label="Sequência atual"
            value={`${stats.streakCount} ${
              stats.streakCount === 1 ? "dia" : "dias"
            }`}
            icon={<Flame className="h-4 w-4" aria-hidden />}
          />
          <Metric
            label="Recorde"
            value={`${stats.longestStreak} ${
              stats.longestStreak === 1 ? "dia" : "dias"
            }`}
            icon={<Sparkles className="h-4 w-4" aria-hidden />}
          />
          <Metric
            label="Tarefas concluídas"
            value={String(stats.totalTasksCompleted)}
            icon={<CheckCircle2 className="h-4 w-4" aria-hidden />}
          />
          <Metric
            label="Conquistas"
            value={`${stats.unlockedCount}/${stats.totalAchievements}`}
            icon={<Trophy className="h-4 w-4" aria-hidden />}
          />
        </dl>

        <div className="mt-5 rounded-2xl border border-[var(--subbackground)] bg-[var(--background)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-bold text-[var(--text)] tabular-nums">
              Nv. {stats.level}
            </span>
            <span className="text-[var(--subText)] tabular-nums">
              {stats.xpInCurrentLevel} / {stats.xpForNextLevel} XP
            </span>
          </div>
          <div
            className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--subbackground)]"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={stats.progressPercent}
            aria-label={`Progresso de XP: ${stats.progressPercent}%`}
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-[var(--primary)] to-[var(--secondary)] transition-all"
              style={{ width: `${stats.progressPercent}%` }}
            />
          </div>
          {isOwner && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text)] tabular-nums">
                <Coins className="h-4 w-4 shrink-0" aria-hidden />
                {stats.coins} moedas
              </span>
              {resolvedCoinHistoryHref && (
                <Link
                  href={resolvedCoinHistoryHref}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-1 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--subbackground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/45"
                >
                  Ver extrato
                  <History
                    className="h-3.5 w-3.5 shrink-0 text-[var(--subText)]"
                    aria-hidden
                  />
                </Link>
              )}
            </div>
          )}
        </div>
      </section>

      <section className="rounded-2xl bg-[var(--bgcard)] p-5 shadow-md sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 text-lg font-bold text-[var(--text)]">
              <Trophy
                className="h-5 w-5 shrink-0 text-[var(--primary)]"
                aria-hidden
              />
              Vitrine de conquistas
            </h3>
            <p className="mt-1 text-sm text-[var(--subText)]">
              {stats.unlockedCount} de {stats.totalAchievements} desbloqueadas
            </p>
          </div>
          {isOwner && (
            <Link
              href="/conquistas"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--subbackground)] px-3 py-2 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--primary)]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/45"
            >
              Ver todas
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          )}
        </div>

        {achievements.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-[var(--subbackground)] bg-[var(--background)] p-6 text-center">
            <Trophy
              className="mx-auto h-10 w-10 text-[var(--subText)]"
              aria-hidden
            />
            <p className="mt-3 font-semibold text-[var(--text)]">
              {isOwner
                ? "Sua vitrine está esperando a primeira conquista"
                : "Nenhuma conquista em destaque ainda"}
            </p>
            <p className="mt-1 text-sm text-[var(--subText)]">
              {isOwner
                ? "Conclua tarefas, mantenha a sequência e desbloqueie medalhas para exibir aqui."
                : "As conquistas desbloqueadas aparecerão aqui."}
            </p>
            {isOwner && (
              <Link
                href="/conquistas"
                className="mt-4 inline-flex items-center gap-2 rounded-full bg-[var(--subbackground)] px-4 py-2 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--primary)]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/45"
              >
                Explorar conquistas
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            )}
          </div>
        ) : (
          <ul className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {achievements.map((achievement) => {
              const unlockedLabel = formatProfileDate(
                achievement.unlockedAt,
                timeZone,
              );
              const rarityDot =
                RARITY_DOT[achievement.rarity] ?? "bg-slate-400";

              return (
                <li
                  key={achievement.id}
                  className="flex min-w-0 items-start gap-3 rounded-2xl border border-[var(--subbackground)] bg-[var(--background)] p-3"
                >
                  <AchievementIcon icon={achievement.icon} />
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <p className="min-w-0 truncate text-sm font-bold text-[var(--text)]">
                        {achievement.name}
                      </p>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--subbackground)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text)]">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${rarityDot}`}
                          aria-hidden
                        />
                        {ACHIEVEMENT_RARITY_LABELS[achievement.rarity]}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-5 text-[var(--subText)]">
                      {achievement.description}
                    </p>
                    {unlockedLabel && (
                      <p className="mt-1 text-[11px] text-[var(--subText)]">
                        Desbloqueada em {unlockedLabel}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function Metric({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-2xl bg-[var(--subbackground)] p-3">
      <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--subText)]">
        {icon}
        <span className="truncate">{label}</span>
      </dt>
      <dd className="mt-1 truncate text-lg font-bold text-[var(--text)] tabular-nums">
        {value}
      </dd>
    </div>
  );
}
