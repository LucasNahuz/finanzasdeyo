import {
  Baby, Banknote, Beer, BookOpen, Briefcase, Building, Bus, Car, CircleEllipsis, CirclePlus,
  Coffee, CreditCard, Droplet, Dumbbell, Flame, Fuel, Gamepad2, Gift, GraduationCap, HandCoins,
  HeartPulse, House, Landmark, Laptop, Lightbulb, PawPrint, PiggyBank, Pill, Pizza, Plane,
  Popcorn, Receipt, Scissors, Shirt, ShoppingBag, ShoppingCart, Smartphone, Sofa, Sparkles,
  Stethoscope, Ticket, TrainFront, Trees, Tv, Utensils, Wallet, Wifi, Wrench,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  house: House, building: Building, lightbulb: Lightbulb, flame: Flame, droplet: Droplet,
  wifi: Wifi, smartphone: Smartphone, "shopping-cart": ShoppingCart, utensils: Utensils,
  bus: Bus, "heart-pulse": HeartPulse, pill: Pill, sofa: Sofa, shirt: Shirt, beer: Beer,
  tv: Tv, "graduation-cap": GraduationCap, gift: Gift, "paw-print": PawPrint, receipt: Receipt,
  "circle-ellipsis": CircleEllipsis, briefcase: Briefcase, sparkles: Sparkles,
  "circle-plus": CirclePlus, car: Car, plane: Plane, dumbbell: Dumbbell, "gamepad-2": Gamepad2,
  "book-open": BookOpen, coffee: Coffee, fuel: Fuel, baby: Baby, scissors: Scissors,
  wrench: Wrench, "piggy-bank": PiggyBank, landmark: Landmark, banknote: Banknote,
  wallet: Wallet, "credit-card": CreditCard, "shopping-bag": ShoppingBag, pizza: Pizza,
  "train-front": TrainFront, stethoscope: Stethoscope, popcorn: Popcorn,
  "hand-coins": HandCoins, laptop: Laptop, ticket: Ticket, trees: Trees,
};

// Clases literales para que Tailwind las detecte.
export const CATEGORY_COLORS: Record<string, string> = {
  slate: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
  red: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
  orange: "bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300",
  amber: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  yellow: "bg-yellow-100 text-yellow-700 dark:bg-yellow-950 dark:text-yellow-300",
  lime: "bg-lime-100 text-lime-700 dark:bg-lime-950 dark:text-lime-300",
  green: "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300",
  emerald: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  teal: "bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300",
  cyan: "bg-cyan-100 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300",
  sky: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
  blue: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  indigo: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300",
  violet: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
  purple: "bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300",
  fuchsia: "bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950 dark:text-fuchsia-300",
  pink: "bg-pink-100 text-pink-700 dark:bg-pink-950 dark:text-pink-300",
  rose: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
};

export function CategoryIcon({
  icon,
  color,
  className,
}: {
  icon: string;
  color: string;
  className?: string;
}) {
  const Icon = CATEGORY_ICONS[icon] ?? CircleEllipsis;
  return (
    <span
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-full",
        CATEGORY_COLORS[color] ?? CATEGORY_COLORS.slate,
        className,
      )}
    >
      <Icon className="size-[55%]" aria-hidden />
    </span>
  );
}
