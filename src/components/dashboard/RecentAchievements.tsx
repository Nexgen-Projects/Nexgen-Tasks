import { Lock } from "lucide-react";
import type { DashboardSummary } from "@/lib/dashboard";
import AchievementIcon from "@/components/AchievementIcon";
import DashboardCard from "./DashboardCard";

interface RecentAchievementsProps {
  achievements: DashboardSummary["achievements"];
  className?: string;
}

function formatUnlockedAt(value: string) {
  return new Date(value).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
  });
}

export default function RecentAchievements({
  achievements,
  className,
}: RecentAchievementsProps) {
  const { recent, unlockedCount, totalCount, unseenCount } = achievements;
  const description =
    unseenCount > 0
      ? `${unlockedCount} de ${totalCount} desbloqueadas · ${unseenCount} nova${unseenCount > 1 ? "s" : ""}`
      : `${unlockedCount} de ${totalCount} desbloqueadas`;

  return (
    <DashboardCard
      title="Conquistas recentes"
      description={description}
      action={{ label: "Ver todas", href: "/conquistas" }}
      className={className}
    >
      {recent.length === 0 ? (
        <div className="flex flex-col items-center py-6 text-center">
          <Lock className="mb-2 h-10 w-10 text-[var(--subText)]" aria-hidden />
          <p className="text-sm text-[var(--subText)]">
            Conclua tarefas para desbloquear sua primeira conquista.
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {recent.map((achievement) => (
            <li
              key={achievement.code}
              className="flex min-w-0 items-center gap-3 rounded-2xl bg-[var(--background)] px-3 py-2.5"
            >
              <AchievementIcon icon={achievement.icon} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-[var(--text)]">
                  {achievement.title}
                </p>
                <p className="truncate text-xs text-[var(--subText)]">
                  {achievement.description}
                </p>
              </div>
              <time
                dateTime={achievement.unlockedAt}
                className="flex-shrink-0 text-xs text-[var(--subText)]"
              >
                {formatUnlockedAt(achievement.unlockedAt)}
              </time>
            </li>
          ))}
        </ul>
      )}
    </DashboardCard>
  );
}
