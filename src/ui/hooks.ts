import { useMemo } from 'react';
import { db } from '@/data/db';
import { useLiveQuery } from '@/data/useData';
import { BUILTIN_CATEGORIES, registerCustomCategories, type Category } from '@/shared/lib/categories';
import { useSettings } from '@/state/settings';

/**
 * Built-in categories plus your own. Also registers your own ones so
 * getCategory() can name them anywhere (labels, stats, statements).
 */
export function useCategories(): Category[] {
  const customs = useLiveQuery(() => db.customCategories.orderBy('createdAt').toArray(), []);
  return useMemo(() => {
    if (!customs) return BUILTIN_CATEGORIES;
    return registerCustomCategories(customs.map((c) => ({ key: c.key, label: c.label })));
  }, [customs]);
}

/** Remember a currency as recently used (newest first, six at most). */
export function noteCurrencyUsed(code: string): void {
  const s = useSettings.getState();
  s.set({ recentCurrencies: [code, ...s.recentCurrencies.filter((c) => c !== code)].slice(0, 6) });
}
