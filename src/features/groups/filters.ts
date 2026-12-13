import { getCategory } from '@/domain/categories';
import type { Expense } from '@/domain/types';

/** What the group's expense list and stats are narrowed to. Empty strings mean "any". */
export interface ExpenseFilterState {
  query: string;
  memberId: string;
  category: string;
  /** YYYY-MM-DD, '' = no lower bound. */
  from: string;
  /** YYYY-MM-DD, '' = no upper bound. */
  to: string;
  withReceipt: boolean;
}

export const EMPTY_FILTERS: ExpenseFilterState = {
  query: '',
  memberId: '',
  category: '',
  from: '',
  to: '',
  withReceipt: false,
};

/** How many filters in the panel are on. The search text is counted separately. */
export function panelFilterCount(f: ExpenseFilterState): number {
  return [f.memberId, f.category, f.from || f.to, f.withReceipt ? '1' : ''].filter(Boolean).length;
}

export function anyFilter(f: ExpenseFilterState): boolean {
  return panelFilterCount(f) > 0 || f.query.trim() !== '';
}

/**
 * Narrow expenses. A member matches when they paid or have a share; the search
 * looks at the title, note, category and the names of payers and sharers.
 */
export function applyExpenseFilters(
  expenses: Expense[],
  f: ExpenseFilterState,
  withReceipts: Set<string>,
  nameOf: (memberId: string) => string | undefined,
): Expense[] {
  const q = f.query.trim().toLowerCase();
  return expenses.filter((e) => {
    if (f.memberId && !e.payers.some((p) => p.memberId === f.memberId) && !e.splits.some((s) => s.memberId === f.memberId)) return false;
    if (f.category && e.category !== f.category) return false;
    if (f.from && e.occurredOn < f.from) return false;
    if (f.to && e.occurredOn > f.to) return false;
    if (f.withReceipt && !withReceipts.has(e.id)) return false;
    if (q) {
      const hay = [e.title, e.note, getCategory(e.category).label, ...e.payers.map((p) => nameOf(p.memberId)), ...e.splits.map((s) => nameOf(s.memberId))]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}
