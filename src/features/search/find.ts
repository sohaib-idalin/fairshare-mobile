import type { AppData } from "@/data/useData";
import type { Expense, Friend, FriendTransaction, Group } from "@/domain/types";
import { getCategory } from "@/domain/categories";
import { formatMinor } from "@/domain/money";

export interface SearchResults {
  friends: Friend[];
  groups: Group[];
  expenses: { expense: Expense; group: Group }[];
  transactions: { txn: FriendTransaction; friend: Friend }[];
}

/** Lower case, accents dropped, so "cafe" finds "Café". */
export function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/**
 * Everything that matches every word of the query, in names, titles, notes,
 * categories and amounts. Archived friends and groups are included, deleted
 * ones never.
 */
export function search(
  data: AppData,
  query: string,
  limit = 20,
): SearchResults {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const empty: SearchResults = {
    friends: [],
    groups: [],
    expenses: [],
    transactions: [],
  };
  if (words.length === 0) return empty;
  const hit = (...fields: (string | undefined)[]) => {
    const hay = fold(fields.filter(Boolean).join(" "));
    return words.every((w) => hay.includes(w));
  };
  const amount = (minor: number, cur: string) =>
    `${(minor / 100).toFixed(2)} ${formatMinor(minor, cur, undefined, { signDisplay: "never" })} ${cur}`;

  const friends = data.friends.filter((f) => !f.deletedAt);
  const groups = data.groups.filter((g) => !g.deletedAt);
  const friendById = new Map(friends.map((f) => [f.id, f]));
  const groupById = new Map(groups.map((g) => [g.id, g]));

  return {
    friends: friends.filter((f) => hit(f.name, f.note)).slice(0, limit),
    groups: groups.filter((g) => hit(g.name, g.note)).slice(0, limit),
    expenses: data.expenses
      .filter((e) => !e.deletedAt && groupById.has(e.groupId))
      .map((e) => ({ expense: e, group: groupById.get(e.groupId)! }))
      .filter(({ expense: e, group }) =>
        hit(
          e.title,
          e.note,
          getCategory(e.category).label,
          group.name,
          amount(e.amountMinor, e.currency),
        ),
      )
      .sort((a, b) => b.expense.occurredOn.localeCompare(a.expense.occurredOn))
      .slice(0, limit),
    transactions: data.transactions
      .filter((t) => !t.deletedAt && friendById.has(t.friendId))
      .map((t) => ({ txn: t, friend: friendById.get(t.friendId)! }))
      .filter(({ txn: t, friend }) =>
        hit(
          t.note,
          friend.name,
          t.category ? getCategory(t.category).label : undefined,
          amount(t.amountMinor, t.currency),
        ),
      )
      .sort((a, b) => b.txn.occurredOn.localeCompare(a.txn.occurredOn))
      .slice(0, limit),
  };
}
