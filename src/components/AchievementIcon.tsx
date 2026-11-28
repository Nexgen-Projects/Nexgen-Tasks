import {
  CalendarDays,
  CheckCircle2,
  Flame,
  Star,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import type { AchievementIcon as AchievementIconName } from "@/lib/achievements-catalog";

const ICONS: Record<AchievementIconName, { icon: LucideIcon; className: string }> = {
  check: { icon: CheckCircle2, className: "bg-emerald-500/15 text-emerald-500" },
  flame: { icon: Flame, className: "bg-orange-500/15 text-orange-500" },
  star: { icon: Star, className: "bg-yellow-500/15 text-yellow-500" },
  calendar: { icon: CalendarDays, className: "bg-[var(--primary)]/15 text-[var(--primary)]" },
  trophy: { icon: Trophy, className: "bg-purple-500/15 text-purple-500" },
};

export default function AchievementIcon({
  icon,
  locked = false,
}: {
  icon: AchievementIconName;
  locked?: boolean;
}) {
  const { icon: Icon, className } = ICONS[icon] ?? ICONS.trophy;

  return (
    <span
      className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl ${
        locked ? "bg-[var(--subbackground)] text-[var(--subText)] opacity-60" : className
      }`}
      aria-hidden
    >
      <Icon className="h-5 w-5" />
    </span>
  );
}
