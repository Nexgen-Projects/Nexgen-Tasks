import {
  Award,
  Bird,
  BrainCircuit,
  CalendarCheck2,
  CalendarDays,
  CalendarPlus,
  CheckCheck,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  Flame,
  Ghost,
  Lock,
  Moon,
  MoonStar,
  PartyPopper,
  Repeat,
  RotateCcw,
  ShoppingBag,
  Siren,
  Sparkles,
  Star,
  Sunrise,
  Target,
  Trophy,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { AchievementIcon as AchievementIconName } from "@/lib/achievements-catalog";

const ICONS: Record<string, { icon: LucideIcon; className: string }> = {
  check: { icon: CheckCircle2, className: "bg-emerald-500/15 text-emerald-500" },
  flame: { icon: Flame, className: "bg-orange-500/15 text-orange-500" },
  star: { icon: Star, className: "bg-yellow-500/15 text-yellow-500" },
  calendar: {
    icon: CalendarDays,
    className: "bg-[var(--primary)]/15 text-[var(--primary)]",
  },
  trophy: { icon: Trophy, className: "bg-purple-500/15 text-purple-500" },
  Crown: { icon: Crown, className: "bg-amber-500/15 text-amber-500" },
  Award: { icon: Award, className: "bg-amber-500/15 text-amber-500" },
  Bird: { icon: Bird, className: "bg-sky-500/15 text-sky-500" },
  Flame: { icon: Flame, className: "bg-orange-500/15 text-orange-500" },
  Sunrise: { icon: Sunrise, className: "bg-amber-500/15 text-amber-500" },
  Moon: { icon: Moon, className: "bg-indigo-500/15 text-indigo-400" },
  MoonStar: { icon: MoonStar, className: "bg-indigo-500/15 text-indigo-400" },
  Zap: { icon: Zap, className: "bg-sky-500/15 text-sky-500" },
  Sparkles: { icon: Sparkles, className: "bg-sky-500/15 text-sky-500" },
  Clock: { icon: Clock, className: "bg-sky-500/15 text-sky-500" },
  Siren: { icon: Siren, className: "bg-rose-500/15 text-rose-500" },
  RotateCcw: { icon: RotateCcw, className: "bg-purple-500/15 text-purple-500" },
  CheckCheck: { icon: CheckCheck, className: "bg-purple-500/15 text-purple-500" },
  CalendarPlus: {
    icon: CalendarPlus,
    className: "bg-emerald-500/15 text-emerald-500",
  },
  Target: { icon: Target, className: "bg-purple-500/15 text-purple-500" },
  CalendarCheck2: {
    icon: CalendarCheck2,
    className: "bg-emerald-500/15 text-emerald-500",
  },
  Repeat: { icon: Repeat, className: "bg-purple-500/15 text-purple-500" },
  BrainCircuit: { icon: BrainCircuit, className: "bg-sky-500/15 text-sky-500" },
  ShoppingBag: {
    icon: ShoppingBag,
    className: "bg-emerald-500/15 text-emerald-500",
  },
  Coins: { icon: Coins, className: "bg-amber-500/15 text-amber-500" },
  PartyPopper: {
    icon: PartyPopper,
    className: "bg-purple-500/15 text-purple-500",
  },
  Ghost: { icon: Ghost, className: "bg-sky-500/15 text-sky-500" },
  Lock: { icon: Lock, className: "bg-[var(--subbackground)] text-[var(--subText)]" },
  lock: { icon: Lock, className: "bg-[var(--subbackground)] text-[var(--subText)]" },
};

export default function AchievementIcon({
  icon,
  locked = false,
  className: customClassName,
}: {
  icon: AchievementIconName | string;
  locked?: boolean;
  className?: string;
}) {
  const entry = ICONS[icon] ?? ICONS.trophy;
  const Icon = locked ? Lock : entry.icon;

  return (
    <span
      className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl ${
        locked
          ? "bg-[var(--subbackground)] text-[var(--subText)] opacity-60"
          : (customClassName ?? entry.className)
      }`}
      aria-hidden
    >
      <Icon className="h-5 w-5" />
    </span>
  );
}
