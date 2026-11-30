import {
  Crown,
  FileText,
  Gem,
  Leaf,
  Moon,
  MoonStar,
  Palette,
  Sparkles,
  Sun,
  Waves,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { ThemeId } from "@/lib/themes";

const THEME_ICONS: Record<ThemeId, LucideIcon> = {
  default: Palette,
  dracula: Moon,
  emerald: Leaf,
  aurora: Sparkles,
  cyberpunk: Zap,
  nebula: MoonStar,
  gold: Crown,
  paper: FileText,
  forest: Leaf,
  ruby: Gem,
  ocean: Waves,
  eclipse: Sun,
};

export default function ThemeIcon({
  theme,
  className,
}: {
  theme: ThemeId;
  className?: string;
}) {
  const Icon = THEME_ICONS[theme] ?? Palette;

  return <Icon className={className} aria-hidden />;
}
