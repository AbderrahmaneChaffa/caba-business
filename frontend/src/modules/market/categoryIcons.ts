import {
  Baby,
  BookOpen,
  Briefcase,
  Car,
  Dumbbell,
  Footprints,
  Gem,
  Leaf,
  Package,
  Shirt,
  Smartphone,
  Sofa,
  Sparkles,
  ToyBrick,
  Tv,
  Utensils,
  Watch,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

/** Dessins que l'administration peut donner à une catégorie : même liste que MarketCategory::ICONS. */
const ICONS: Record<string, LucideIcon> = {
  shirt: Shirt,
  footprints: Footprints,
  watch: Watch,
  gem: Gem,
  sparkles: Sparkles,
  smartphone: Smartphone,
  tv: Tv,
  sofa: Sofa,
  utensils: Utensils,
  baby: Baby,
  toy: ToyBrick,
  dumbbell: Dumbbell,
  car: Car,
  wrench: Wrench,
  book: BookOpen,
  briefcase: Briefcase,
  leaf: Leaf,
  package: Package,
};

export const CATEGORY_ICONS = Object.keys(ICONS);
export const categoryIcon = (name: string) => ICONS[name] ?? Package;
