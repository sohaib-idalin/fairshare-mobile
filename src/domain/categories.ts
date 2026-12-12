/** Expense categories: the 20 built-ins and any custom ones, by key. Icons live in ui/categoryIcons. */
/** Max length of a custom category label. */
export const MAX_CATEGORY_LABEL = 30;

export interface Category {
  key: string;
  label: string;
  custom?: boolean;
}

export const BUILTIN_CATEGORIES: Category[] = [
  { key: 'groceries', label: 'Groceries' },
  { key: 'restaurant', label: 'Restaurant' },
  { key: 'cafe', label: 'Café / Bar' },
  { key: 'transport', label: 'Transport' },
  { key: 'fuel', label: 'Fuel' },
  { key: 'taxi', label: 'Taxi' },
  { key: 'accommodation', label: 'Accommodation' },
  { key: 'travel', label: 'Flights / Travel' },
  { key: 'entertainment', label: 'Entertainment' },
  { key: 'shopping', label: 'Shopping' },
  { key: 'utilities', label: 'Utilities' },
  { key: 'rent', label: 'Rent' },
  { key: 'phone', label: 'Phone / Internet' },
  { key: 'health', label: 'Health' },
  { key: 'gifts', label: 'Gifts' },
  { key: 'education', label: 'Education' },
  { key: 'sports', label: 'Sports' },
  { key: 'home', label: 'Home' },
  { key: 'fees', label: 'Fees' },
  { key: 'other', label: 'Other' },
];

const BY_KEY = new Map(BUILTIN_CATEGORIES.map((c) => [c.key, c]));

/** Custom categories are registered here (from the database) so the sync getCategory() resolves them. */
const customMap = new Map<string, Category>();
/** Replace the registered customs; returns the full list (built-ins + customs). */
export function registerCustomCategories(list: { key: string; label: string }[]): Category[] {
  customMap.clear();
  for (const c of list) customMap.set(c.key, { key: c.key, label: c.label, custom: true });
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
