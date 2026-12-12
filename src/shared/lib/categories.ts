/**
 * Icons are named, not imported, so this module stays free of React Native and
 * runs in unit tests. The UI maps each name to a lucide-react-native icon
 * (src/components/category-icon.tsx).
 */
export type CategoryIconName =
  | 'ShoppingCart' | 'Utensils' | 'Coffee' | 'Bus' | 'Fuel' | 'Car' | 'BedDouble' | 'Plane' | 'Ticket'
  | 'ShoppingBag' | 'Zap' | 'KeyRound' | 'Wifi' | 'HeartPulse' | 'Gift' | 'GraduationCap' | 'Dumbbell'
  | 'Sofa' | 'Receipt' | 'CircleDashed' | 'Tag';

/** Max length of a custom category label. */
export const MAX_CATEGORY_LABEL = 30;

export interface Category {
  key: string;
  label: string;
  icon: CategoryIconName;
  custom?: boolean;
}

export const BUILTIN_CATEGORIES: Category[] = [
  { key: 'groceries', label: 'Groceries', icon: 'ShoppingCart' },
  { key: 'restaurant', label: 'Restaurant', icon: 'Utensils' },
  { key: 'cafe', label: 'Café / Bar', icon: 'Coffee' },
  { key: 'transport', label: 'Transport', icon: 'Bus' },
  { key: 'fuel', label: 'Fuel', icon: 'Fuel' },
  { key: 'taxi', label: 'Taxi', icon: 'Car' },
  { key: 'accommodation', label: 'Accommodation', icon: 'BedDouble' },
  { key: 'travel', label: 'Flights / Travel', icon: 'Plane' },
  { key: 'entertainment', label: 'Entertainment', icon: 'Ticket' },
  { key: 'shopping', label: 'Shopping', icon: 'ShoppingBag' },
  { key: 'utilities', label: 'Utilities', icon: 'Zap' },
  { key: 'rent', label: 'Rent', icon: 'KeyRound' },
  { key: 'phone', label: 'Phone / Internet', icon: 'Wifi' },
  { key: 'health', label: 'Health', icon: 'HeartPulse' },
  { key: 'gifts', label: 'Gifts', icon: 'Gift' },
  { key: 'education', label: 'Education', icon: 'GraduationCap' },
  { key: 'sports', label: 'Sports', icon: 'Dumbbell' },
  { key: 'home', label: 'Home', icon: 'Sofa' },
  { key: 'fees', label: 'Fees', icon: 'Receipt' },
  { key: 'other', label: 'Other', icon: 'CircleDashed' },
];

const BY_KEY = new Map(BUILTIN_CATEGORIES.map((c) => [c.key, c]));

/** Custom categories are registered here (from Dexie) so the sync getCategory() resolves them. */
const customMap = new Map<string, Category>();
/** Replace the registered customs; returns the full list (built-ins + customs). */
export function registerCustomCategories(list: { key: string; label: string }[]): Category[] {
  customMap.clear();
  for (const c of list) customMap.set(c.key, { key: c.key, label: c.label, icon: 'Tag', custom: true });
  return allCategories();
}

/** All categories currently known (built-ins + registered customs) for pickers. */
export function allCategories(): Category[] {
  return [...BUILTIN_CATEGORIES, ...customMap.values()];
}

export function getCategory(key: string | undefined): Category {
  if (key) {
    const hit = BY_KEY.get(key) ?? customMap.get(key);
    if (hit) return hit;
  }
  return BUILTIN_CATEGORIES[BUILTIN_CATEGORIES.length - 1]!;
}
