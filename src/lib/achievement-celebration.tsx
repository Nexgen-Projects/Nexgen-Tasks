"use client";

import { Trophy } from "lucide-react";
import { toast } from "react-toastify";
import type { UnlockedAchievement } from "@/lib/achievements-catalog";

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
    const bonusLabel = totalBonusXp > 0 ? ` (+${totalBonusXp} XP)` : "";
    toast.info(
      `${achievements.length} conquistas desbloqueadas!${bonusLabel} Veja em Conquistas.`,
      { icon },
    );
    return;
  }

  for (const achievement of achievements) {
    const label = achievement.name ?? achievement.title;
    const bonus = achievement.xpReward > 0 ? ` (+${achievement.xpReward} XP)` : "";
    toast.info(`Conquista desbloqueada: ${label}${bonus}`, { icon });
  }
}
