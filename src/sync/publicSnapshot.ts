import { directFriendNet, groupMemberNets, friendTxnSign } from '@/domain/balance';
import { simplifyDebts } from '@/domain/simplify';
import { initials } from '@/shared/lib/avatar';
import type { Expense, Friend, FriendTransaction, Group, GroupMember } from '@/domain/types';

/**
 * What a public read-only link shows (spec: Public read-only viewer).
 *
 * Built on the device and uploaded as one JSON document; anonymous viewers
 * read only this, never the real tables. It carries no ids, accounts, emails,
 * attachments or comments, only names (or initials), amounts and dates.
 */
export interface PublicOptions {
  maskNames: boolean;
  includeNotes: boolean;
}

export interface PublicSnapshot {
  v: 1;
  kind: 'pair' | 'group';
  title: string;
  emoji?: string;
  generatedAt: number;
  /** Per currency, each person's net: positive means they are owed. */
  balances: { currency: string; rows: { name: string; net: number }[] }[];
  /** Who should pay whom to settle everything. */
  settle: { currency: string; from: string; to: string; amount: number }[];
  history: PublicHistoryItem[];
  /** True when older history was left out to keep the page small. */
  truncated: boolean;
}

export interface PublicHistoryItem {
  date: string;
  title: string;
  kind: 'expense' | 'income' | 'transfer' | 'payment' | 'settlement';
  currency: string;
  amount: number;
  paidBy: string;
  note?: string;
}

export const PUBLIC_HISTORY_LIMIT = 300;
export const DEFAULT_PUBLIC_OPTIONS: PublicOptions = { maskNames: false, includeNotes: false };

/**
 * Labels people for a public page. Balances are keyed by label, so two
 * different people always get different labels, even with the same name (or
 * the same initials when names are masked): the second gets a number.
 */
function namer(mask: boolean) {
  const byKey = new Map<string, string>();
  const used = new Set<string>();
  return (key: string, name: string): string => {
    const hit = byKey.get(key);
    if (hit) return hit;
    const clean = name.trim() || 'Someone';
    const base = mask ? initials(clean) || '?' : clean;
    let label = base;
    for (let i = 2; used.has(label); i++) label = mask ? `${base}${i}` : `${base} (${i})`;
    byKey.set(key, label);
    used.add(label);
    return label;
  };
}

function cutHistory(items: PublicHistoryItem[]): { history: PublicHistoryItem[]; truncated: boolean } {
  const sorted = [...items].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return { history: sorted.slice(0, PUBLIC_HISTORY_LIMIT), truncated: sorted.length > PUBLIC_HISTORY_LIMIT };
}

function settleFor(nets: Record<string, Record<string, number>>): PublicSnapshot['settle'] {
  const byCurrency: Record<string, Record<string, number>> = {};
  for (const [who, map] of Object.entries(nets)) {
    for (const [cur, v] of Object.entries(map)) if (v) (byCurrency[cur] ??= {})[who] = v;
  }
  const out: PublicSnapshot['settle'] = [];
  for (const cur of Object.keys(byCurrency).sort()) {
    for (const t of simplifyDebts(byCurrency[cur]!)) out.push({ currency: cur, from: t.from, to: t.to, amount: t.amount });
  }
  return out;
}

function balancesFor(nets: Record<string, Record<string, number>>): PublicSnapshot['balances'] {
  const byCurrency: Record<string, { name: string; net: number }[]> = {};
  for (const [name, map] of Object.entries(nets)) {
    for (const [cur, net] of Object.entries(map)) if (net) (byCurrency[cur] ??= []).push({ name, net });
  }
  return Object.keys(byCurrency)
    .sort()
    .map((currency) => ({ currency, rows: byCurrency[currency]!.sort((a, b) => b.net - a.net || a.name.localeCompare(b.name)) }));
}

/** A friend pair, seen from your side: `me` is your display name. */
export function buildPairSnapshot(friend: Friend, txns: FriendTransaction[], me: string, opts: PublicOptions, now = Date.now()): PublicSnapshot {
  const name = namer(opts.maskNames);
  const meName = name('me', me);
  const peerName = name('peer', friend.peerName || friend.name);
  const live = txns.filter((t) => !t.deletedAt && t.friendId === friend.id);
  // directFriendNet: positive means the friend owes you, so you are owed.
  const net = directFriendNet(live);
  const nets: Record<string, Record<string, number>> = { [meName]: {}, [peerName]: {} };
  for (const [cur, v] of Object.entries(net)) {
    nets[meName]![cur] = v;
    nets[peerName]![cur] = -v;
  }
  const items = live.map((t): PublicHistoryItem => {
    // Positive sign: you paid for the friend (or the friend paid you back).
    const youPaid = t.type === 'settlement' ? t.settlementPayer === 'you' : friendTxnSign(t) > 0;
    return {
      date: t.occurredOn,
      title: t.type === 'settlement' ? 'Settle up' : t.category ? t.category : t.type === 'give' ? 'Paid' : 'Received',
      kind: t.type === 'settlement' ? 'settlement' : 'payment',
      currency: t.currency,
      amount: t.amountMinor,
      paidBy: youPaid ? meName : peerName,
      ...(opts.includeNotes && t.note ? { note: t.note.slice(0, 280) } : {}),
    };
  });
  return {
    v: 1,
    kind: 'pair',
    title: `${meName} & ${peerName}`,
    generatedAt: now,
    balances: balancesFor(nets),
    settle: settleFor(nets),
    ...cutHistory(items),
  };
}

export function buildGroupSnapshot(group: Group, members: GroupMember[], expenses: Expense[], opts: PublicOptions, now = Date.now()): PublicSnapshot {
  const name = namer(opts.maskNames);
  const memberName = new Map(members.map((m) => [m.id, name(m.id, m.displayName)]));
  const label = (id: string) => memberName.get(id) ?? name(`?${id}`, 'Someone');
  const live = expenses.filter((e) => !e.deletedAt && e.groupId === group.id);
  const byMember = groupMemberNets(live);
  const nets: Record<string, Record<string, number>> = {};
  for (const [id, map] of Object.entries(byMember)) {
    const n = label(id);
    const into = (nets[n] ??= {});
    for (const [cur, v] of Object.entries(map)) into[cur] = (into[cur] ?? 0) + v;
  }
  const items = live.map((e): PublicHistoryItem => ({
    date: e.occurredOn,
    title: e.title || e.category || (e.type === 'transfer' ? 'Transfer' : e.type === 'income' ? 'Income' : 'Expense'),
    kind: e.type,
    currency: e.currency,
    amount: e.amountMinor,
    paidBy: e.payers.map((p) => label(p.memberId)).join(', '),
    ...(opts.includeNotes && e.note ? { note: e.note.slice(0, 280) } : {}),
  }));
  return {
    v: 1,
    kind: 'group',
    title: opts.maskNames ? initials(group.name) || '?' : group.name,
    ...(group.emoji ? { emoji: group.emoji } : {}),
    generatedAt: now,
    balances: balancesFor(nets),
    settle: settleFor(nets),
    ...cutHistory(items),
  };
}
