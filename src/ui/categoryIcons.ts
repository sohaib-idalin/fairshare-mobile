import {
  ShoppingCart, Utensils, Coffee, Bus, Fuel, Car, BedDouble, Plane, Ticket,
  ShoppingBag, Zap, KeyRound, Wifi, HeartPulse, Gift, GraduationCap, Dumbbell,
  Sofa, Receipt, CircleDashed, Tag, type LucideIcon,
} from 'lucide-react-native';

/** The icon for each built-in category, as on the web app. Custom ones get a tag. */
const ICONS: Record<string, LucideIcon> = {
  groceries: ShoppingCart, restaurant: Utensils, cafe: Coffee, transport: Bus, fuel: Fuel, taxi: Car,
  accommodation: BedDouble, travel: Plane, entertainment: Ticket, shopping: ShoppingBag, utilities: Zap,
  rent: KeyRound, phone: Wifi, health: HeartPulse, gifts: Gift, education: GraduationCap, sports: Dumbbell,
  home: Sofa, fees: Receipt, other: CircleDashed,
};

export function categoryIcon(key: string | undefined): LucideIcon {
  return (key && ICONS[key]) || (key ? Tag : CircleDashed);
}
