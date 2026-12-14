import { describe, expect, it } from "vitest";
import * as NEW from "./select";
import * as OLD from "./select.reference";
import type { AppData } from "./useData";
import type { Envelope, Expense, Friend, FriendTransaction, Group, GroupMember } from "@/domain/types";

// Seeded random numbers, so a failure can be replayed.
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

const CUR = ["MAD", "EUR", "USD", "JPY", "GBP"];

function randomData(seed: number): AppData {
  const r = rng(seed);
  const int = (n: number) => Math.floor(r() * n);
  const pick = <T,>(a: T[]) => a[int(a.length)]!;
  let t = 0;
  const env = (): Envelope => ({
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: ++t,
    serverUpdatedAt: null,
    deletedAt: r() < 0.08 ? "2026-02-01T00:00:00.000Z" : null,
    rev: 1,
    lastEditedBy: { deviceId: "x", displayName: "You" },
    tier: "local",
  });
  const date = () => `2026-${String(int(12) + 1).padStart(2, "0")}-${String(int(28) + 1).padStart(2, "0")}`;
  const friends: Friend[] = Array.from({ length: 2 + int(12) }, (_, i) => ({
    id: `f${i}`, name: `F${i}`, archived: r() < 0.15, pinned: r() < 0.1, ...env(),
  }));
  const groups: Group[] = Array.from({ length: 1 + int(7) }, (_, i) => ({
    id: `g${i}`, name: `G${i}`, currency: pick(CUR), archived: r() < 0.15, pinned: false, ...env(),
  }));
  const members: GroupMember[] = [];
  for (const g of groups) {
    if (r() > 0.05) members.push({ id: `${g.id}-you`, groupId: g.id, displayName: "You", kind: "you", defaultWeight: 1, role: "owner", ...env() });
    const n = 1 + int(5);
    for (let k = 0; k < n; k++) {
      const linked = r() < 0.8 ? pick(friends).id : undefined;
      members.push({
        id: `${g.id}-m${k}`, groupId: g.id, displayName: `M${k}`, kind: "friend",
        defaultWeight: 1 + int(3), role: "member", ...(linked ? { linkedFriendId: linked } : {}), ...env(),
      });
    }
  }
  const expenses: Expense[] = [];
  const nExp = int(120);
  for (let i = 0; i < nExp; i++) {
    const g = pick(groups);
    const ms = members.filter((m) => m.groupId === g.id);
    if (!ms.length) continue;
    const currency = r() < 0.7 ? g.currency : pick(CUR);
    const total = 1 + int(2_000_000);
    // One or two payers that add up to the total.
    const p1 = pick(ms);
    const payers = r() < 0.25 && ms.length > 1
      ? (() => { const a = int(total); const p2 = pick(ms.filter((m) => m.id !== p1.id)); return [{ memberId: p1.id, amountMinor: a }, { memberId: p2.id, amountMinor: total - a }]; })()
      : [{ memberId: p1.id, amountMinor: total }];
    // Shares that add up to the total, uneven on purpose.
    const who = ms.filter(() => r() < 0.75);
    const sharers = who.length ? who : [pick(ms)];
    const weights = sharers.map(() => 1 + int(5));
    const sum = weights.reduce((a, b) => a + b, 0);
    let left = total;
    const splits = sharers.map((m, j) => {
      const s = j === sharers.length - 1 ? left : Math.floor((total * weights[j]!) / sum);
      left -= s;
      return { memberId: m.id, shareMinor: s };
    });
    const type = r() < 0.8 ? "expense" : r() < 0.5 ? "income" : "transfer";
    expenses.push({
      id: `e${i}`, groupId: g.id, type: type as Expense["type"], occurredOn: date(), currency,
      amountMinor: total, splitMethod: "shares" as Expense["splitMethod"], payers, splits, ...env(),
    });
  }
  const transactions: FriendTransaction[] = Array.from({ length: int(60) }, (_, i) => {
    const type = pick(["give", "receive", "settlement"] as const);
    return {
      id: `t${i}`, friendId: pick(friends).id, type, ...(type === "settlement" ? { settlementPayer: pick(["you", "friend"] as const) } : {}),
      amountMinor: 1 + int(500_000), currency: pick(CUR), occurredOn: date(), ...env(),
    };
  });
  return { friends, groups, members, expenses, transactions };
}

// Fresh arrays for the old code, so neither side can lean on the other's caches.
const copy = (d: AppData): AppData => JSON.parse(JSON.stringify(d));

const RUNS = 800;

describe("faster selectors give exactly the old answers", () => {
  it(`matches on ${RUNS} random data sets`, () => {
    let compared = 0;
    for (let seed = 1; seed <= RUNS; seed++) {
      const d = randomData(seed);
      const o = copy(d);
      const ctx = `seed ${seed}`;
      expect(NEW.overallTotals(d), ctx).toEqual(OLD.overallTotals(o));
      expect(NEW.directOnlyTotals(d), ctx).toEqual(OLD.directOnlyTotals(o));
      expect(NEW.groupsSurfacedTotals(d), ctx).toEqual(OLD.groupsSurfacedTotals(o));
      expect(NEW.allGroupsNet(d), ctx).toEqual(OLD.allGroupsNet(o));
      expect(NEW.allPeopleBalances(d), ctx).toEqual(OLD.allPeopleBalances(o));
      expect(NEW.trashCount(d), ctx).toEqual(OLD.trashCount(o));
      expect(NEW.usedCurrencies(d), ctx).toEqual(OLD.usedCurrencies(o));
      for (const f of d.friends) {
        expect(NEW.combinedNetFor(d, f.id), ctx).toEqual(OLD.combinedNetFor(o, f.id));
        expect(NEW.directNetFor(d, f.id), ctx).toEqual(OLD.directNetFor(o, f.id));
        expect(NEW.friendGroupDerived(d, f.id), ctx).toEqual(OLD.friendGroupDerived(o, f.id));
        expect(NEW.friendTxns(d, f.id), ctx).toEqual(OLD.friendTxns(o, f.id));
        expect(NEW.archiveFriendBlocker(d, f.id), ctx).toEqual(OLD.archiveFriendBlocker(o, f.id));
        expect(NEW.deleteFriendBlocker(d, f.id), ctx).toEqual(OLD.deleteFriendBlocker(o, f.id));
        compared++;
      }
      for (const g of d.groups) {
        expect(NEW.yourGroupNet(d, g.id), ctx).toEqual(OLD.yourGroupNet(o, g.id));
        expect(NEW.memberNetRows(d, g.id), ctx).toEqual(OLD.memberNetRows(o, g.id));
        expect(NEW.groupExpenses(d, g.id), ctx).toEqual(OLD.groupExpenses(o, g.id));
        expect(NEW.groupMembers(d, g.id), ctx).toEqual(OLD.groupMembers(o, g.id));
        expect(NEW.archiveGroupBlocker(d, g.id), ctx).toEqual(OLD.archiveGroupBlocker(o, g.id));
        compared++;
      }
    }
    console.log(`compared ${compared} friend and group results`);
  });

  it("stays right after one table changes and the others are reused", () => {
    for (let seed = 1; seed <= 500; seed++) {
      const d = randomData(seed);
      NEW.overallTotals(d);
      for (const f of d.friends) NEW.combinedNetFor(d, f.id);
      // A new snapshot as the app makes it: only the expenses list is new.
      const more = randomData(seed + 10_000).expenses.filter((e) => d.groups.some((g) => g.id === e.groupId));
      const next: AppData = { ...d, expenses: [...d.expenses, ...more.map((e, i) => ({ ...e, id: `x${i}` }))] };
      const o = copy(next);
      expect(NEW.overallTotals(next), `seed ${seed}`).toEqual(OLD.overallTotals(o));
      for (const f of next.friends) expect(NEW.combinedNetFor(next, f.id), `seed ${seed}`).toEqual(OLD.combinedNetFor(o, f.id));
      // And only the members list is new (a member removed).
      const m2: AppData = { ...next, members: next.members.filter((_, i) => i % 4 !== 1) };
      const o2 = copy(m2);
      expect(NEW.overallTotals(m2), `seed ${seed}`).toEqual(OLD.overallTotals(o2));
      for (const f of m2.friends) expect(NEW.combinedNetFor(m2, f.id), `seed ${seed}`).toEqual(OLD.combinedNetFor(o2, f.id));
      for (const g of m2.groups) expect(NEW.memberNetRows(m2, g.id), `seed ${seed}`).toEqual(OLD.memberNetRows(o2, g.id));
    }
  });
});
