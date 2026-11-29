"use client";

import { Coins, Palette, Star, Trophy } from "lucide-react";
import { toast } from "react-toastify";
import type { UnlockedAchievement } from "@/lib/achievements-catalog";
import type { ThemeCatalogEntry } from "@/lib/themes";

function RewardSummary({
  xpReward,
  coinReward,
}: {
  xpReward: number;
  coinReward: number;
}) {
  if (xpReward <= 0 && coinReward <= 0) return null;

  return (
    <span className="mt-1 flex flex-wrap items-center gap-2 text-xs opacity-90">
      {xpReward > 0 && (
        <span className="inline-flex items-center gap-1">
          <Star className="h-3.5 w-3.5 text-yellow-400" aria-hidden />
          +{xpReward} XP
        </span>
      )}
      {xpReward > 0 && coinReward > 0 && <span aria-hidden>·</span>}
      {coinReward > 0 && (
        <span className="inline-flex items-center gap-1">
          <Coins className="h-3.5 w-3.5 text-amber-400" aria-hidden />
          +{coinReward} moedas
        </span>
      )}
    </span>
  );
}

/**
 * Exibe notificações de conquistas desbloqueadas e atualiza o selo na Sidebar.
 * Agrupa em uma única notificação quando 3+ conquistas são liberadas ao mesmo tempo.
 */
export function notifyUnlockedAchievements(
  achievements: UnlockedAchievement[] | undefined | null,
) {
  if (!Array.isArray(achievements) || achievements.length === 0) return;

  window.dispatchEvent(new CustomEvent("achievements:unlocked"));

  const icon = <Trophy className="h-5 w-5 text-amber-500" aria-hidden />;

  if (achievements.length >= 3) {
    const totalBonusXp = achievements.reduce(
      (sum, item) => sum + (item.xpReward > 0 ? item.xpReward : 0),
      0,
    );
    const totalBonusCoins = achievements.reduce(
      (sum, item) => sum + ((item.coinReward ?? 0) > 0 ? item.coinReward : 0),
      0,
    );
    toast.info(
      <div className="flex flex-col">
        <span>
          {achievements.length} conquistas desbloqueadas! Veja em Conquistas.
        </span>
        <RewardSummary xpReward={totalBonusXp} coinReward={totalBonusCoins} />
      </div>,
      { icon },
    );
    return;
  }

  for (const achievement of achievements) {
    const label = achievement.name ?? achievement.title;
    const xpReward = achievement.xpReward > 0 ? achievement.xpReward : 0;
    const coinReward =
      (achievement.coinReward ?? 0) > 0 ? achievement.coinReward : 0;
    toast.info(
      <div className="flex flex-col">
        <span>Conquista desbloqueada: {label}</span>
        <RewardSummary xpReward={xpReward} coinReward={coinReward} />
      </div>,
      { icon },
    );
  }
}

export function notifyUnlockedThemes(
  themes: ThemeCatalogEntry[] | undefined | null,
) {
  if (!Array.isArray(themes) || themes.length === 0) return;

  const icon = <Palette className="h-5 w-5 text-amber-500" aria-hidden />;
  for (const theme of themes) {
    toast.success(`Novo tema desbloqueado: ${theme.name}`, { icon });
  }
}
