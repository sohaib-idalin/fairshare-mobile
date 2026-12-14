import { describe, expect, it } from "vitest";
import {
  allGroupsNet,
  combinedNetFor,
  directNetFor,
  friendGroupDerived,
  groupsSurfacedTotals,
  overallTotals,
  yourGroupNet,
  activeFriends,
  activeGroups,
} from "./select";
import type { AppData } from "./useData";
import type {
  Envelope,
  Expense,
  Friend,
  FriendTransaction,
  Group,
  GroupMember,
} from "@/domain/types";

/**
 * A heavy user's data: 60 friends, 25 groups, 6,000 expenses and 3,000 direct
 * transactions. The Home and Friends screens must work out every balance from
 * it in well under a frame budget's worth of seconds, or the app stutters
 * after each save.
 */

const env = (i: number): Envelope => ({
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: i,
  serverUpdatedAt: null,
  deletedAt: null,
  rev: 1,
  lastEditedBy: { deviceId: "test", displayName: "You" },
  tier: "local",
});

function heavyData(): AppData {
  const friends: Friend[] = Array.from({ length: 60 }, (_, i) => ({
    id: `f${i}`,
    name: `Friend ${i}`,
    archived: false,
    pinned: false,
    ...env(i),
  }));
  const groups: Group[] = Array.from({ length: 25 }, (_, i) => ({
    id: `g${i}`,
    name: `Group ${i}`,
    currency: "MAD",
    archived: false,
    pinned: false,
    ...env(i),
  }));
  const members: GroupMember[] = [];
  for (const g of groups) {
    members.push({
      id: `${g.id}-you`,
      groupId: g.id,
      displayName: "You",
      kind: "you",
      defaultWeight: 1,
      role: "owner",
      ...env(0),
    });
    for (let k = 0; k < 6; k++) {
      const f = friends[(Number(g.id.slice(1)) * 3 + k) % friends.length]!;
      members.push({
        id: `${g.id}-${f.id}`,
        groupId: g.id,
        displayName: f.name,
        kind: "friend",
        defaultWeight: 1,
        role: "member",
        linkedFriendId: f.id,
        ...env(0),
      });
    }
  }
  const expenses: Expense[] = [];
  for (let i = 0; i < 6000; i++) {
    const g = groups[i % groups.length]!;
    const ms = members.filter((m) => m.groupId === g.id);
    const payer = ms[i % ms.length]!;
    const total = 1000 + (i % 97) * 10;
    const each = Math.floor(total / ms.length);
    expenses.push({
      id: `e${i}`,
      groupId: g.id,
      type: "expense",
      occurredOn: `2026-${String((i % 12) + 1).padStart(2, "0")}-${String((i % 28) + 1).padStart(2, "0")}`,
      currency: "MAD",
      amountMinor: each * ms.length,
      splitMethod: "equal",
      payers: [{ memberId: payer.id, amountMinor: each * ms.length }],
      splits: ms.map((m) => ({ memberId: m.id, shareMinor: each })),
      ...env(i),
    });
  }
  const transactions = Array.from({ length: 3000 }, (_, i) => ({
    id: `t${i}`,
    friendId: `f${i % 60}`,
    type: "lent",
    occurredOn: "2026-03-01",
    currency: "MAD",
    amountMinor: 500 + i,
    ...env(i),
  })) as unknown as FriendTransaction[];
  return { friends, groups, members, expenses, transactions };
}

describe("selectors on a heavy data set", () => {
  it("works out Home, Friends and Groups quickly", () => {
    const base = heavyData();
    // Fresh arrays each time, so no run reuses another's indexes.
    const fresh = () => ({
      friends: base.friends.slice(),
      groups: base.groups.slice(),
      members: base.members.slice(),
      expenses: base.expenses.slice(),
      transactions: base.transactions.slice(),
    });
    const once = (data: ReturnType<typeof heavyData>) => {
      const t0 = performance.now();
      // Home
      overallTotals(data);
      // Friends screen: every row and the two summary totals
      for (const f of activeFriends(data)) {
        combinedNetFor(data, f.id);
        directNetFor(data, f.id);
        friendGroupDerived(data, f.id);
      }
      groupsSurfacedTotals(data);
      // Groups screen
      for (const g of activeGroups(data)) yourGroupNet(data, g.id);
      allGroupsNet(data);
      return performance.now() - t0;
    };
    // One warm-up, then the best of three: a busy test machine can stall a
    // single run, which says nothing about the code.
    once(fresh());
    const ms = Math.min(once(fresh()), once(fresh()), once(fresh()));
    console.log(`heavy selectors: ${ms.toFixed(0)} ms`);
    expect(ms).toBeLessThan(150);
  });
});
