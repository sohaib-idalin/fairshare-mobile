import {
  ShoppingCart, Utensils, Coffee, Bus, Fuel, Car, BedDouble, Plane, Ticket,
  ShoppingBag, Zap, KeyRound, Wifi, HeartPulse, Gift, GraduationCap, Dumbbell,
  Sofa, Receipt, CircleDashed, Tag, type LucideIcon,
} from 'lucide-react-native';
import type { CategoryIconName } from '@/shared/lib/categories';
import { getCategory } from '@/shared/lib/categories';

export * from 'lucide-react-native';

const CATEGORY_ICONS: Record<CategoryIconName, LucideIcon> = {
  ShoppingCart, Utensils, Coffee, Bus, Fuel, Car, BedDouble, Plane, Ticket,
  ShoppingBag, Zap, KeyRound, Wifi, HeartPulse, Gift, GraduationCap, Dumbbell,
  Sofa, Receipt, CircleDashed, Tag,
};

export function CategoryIcon({ category, size = 20, color }: { category: string | undefined; size?: number; color: string }) {
  const Icon = CATEGORY_ICONS[getCategory(category).icon];
  return <Icon size={size} color={color} />;
}
