import {
  Briefcase,
  Car,
  Film,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Laptop,
  MoreHorizontal,
  Percent,
  PlusCircle,
  ShoppingBag,
  Tag,
  TrendingUp,
  Utensils,
  Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

const ICON_MAP: Record<string, LucideIcon> = {
  Briefcase,
  Car,
  Film,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Laptop,
  MoreHorizontal,
  Percent,
  PlusCircle,
  ShoppingBag,
  Tag,
  TrendingUp,
  Utensils,
  Zap,
};

export function CategoryIcon({
  name,
  color,
  size = 18,
}: {
  name?: string;
  color?: string;
  size?: number;
}) {
  const Icon = (name && ICON_MAP[name]) || Tag;
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-xl"
      style={{
        width: size + 18,
        height: size + 18,
        backgroundColor: color ? `${color}22` : 'rgba(69,184,140,0.16)',
        color: color || 'var(--emerald-primary)',
      }}
    >
      <Icon size={size} aria-hidden="true" />
    </span>
  );
}
