import { beforeEach, describe, expect, it } from 'vitest';
import { openTestStore } from './testdb';
import { db } from './db';
import * as repo from './repos';
import { exportAll, importBundle, seedDemo, clearFriends } from './dataio';
import { reconcileAttachments, listAttachments, setAttachmentFiles, pendingFromPick } from './attachments';
import { logActivity, getLastSeen, markActivitySeen } from './activity';
import { resetApp } from './reset';
import { overallTotals, directNetFor, groupExpenses, yourGroupNet } from './select';
import type { AppData } from './useData';

/** The same snapshot useAppData reads, straight from the test database. */
function data(): AppData {
  return {
    friends: db.friends.allSync(),
    transactions: db.friendTransactions.allSync(),
    groups: db.groups.allSync(),
    members: db.groupMembers.allSync(),
    expenses: db.expenses.allSync(),
  };
}

function ok<T>(r: repo.GuardedValue<T>): T {
  if (!r.ok) throw new Error(r.reason);
  return r.value;
}

beforeEach(() => {
  openTestStore();
});

describe('friends', () => {
  it('adds a friend and refuses a second one with the same name', async () => {
    ok(await repo.createFriend({ name: 'Sara' }));
    const again = await repo.createFriend({ name: '  sara ' });
    expect(again.ok).toBe(false);
    expect(db.friends.allSync()).toHaveLength(1);
  });

  it('keeps balances from payments, both ways', async () => {
    const sara = ok(await repo.createFriend({ name: 'Sara' }));
    await repo.addTransaction({ friendId: sara.id, type: 'give', amountMinor: 5000, currency: 'MAD', occurredOn: '2026-12-01' });
    await repo.addTransaction({ friendId: sara.id, type: 'receive', amountMinor: 1200, currency: 'MAD', occurredOn: '2026-12-02' });
    expect(directNetFor(data(), sara.id)).toEqual({ MAD: 3800 });
  });

  it('deletes to the trash, restores, and purges for good', async () => {
    const sara = ok(await repo.createFriend({ name: 'Sara' }));
    const del = await repo.deleteFriend(sara.id);
    expect(del.ok).toBe(true);
    expect(db.friends.getSync(sara.id)?.deletedAt).toBeTruthy();
    await repo.restoreFriend(sara.id);
    expect(db.friends.getSync(sara.id)?.deletedAt).toBeFalsy();
    await repo.deleteFriend(sara.id);
    await repo.purgeFriend(sara.id);
    expect(db.friends.getSync(sara.id)).toBeUndefined();
  });

  it('records what changed when a payment is edited', async () => {
    const sara = ok(await repo.createFriend({ name: 'Sara' }));
    const t = await repo.addTransaction({ friendId: sara.id, type: 'give', amountMinor: 5000, currency: 'MAD', occurredOn: '2026-12-01' });
    await repo.updateTransaction(t.id, { amountMinor: 6000 });
    await Promise.resolve();
    const edits = db.editHistory.allSync().filter((e) => e.entityId === t.id);
    expect(edits.length).toBe(1);
    expect(db.friendTransactions.getSync(t.id)?.amountMinor).toBe(6000);
    expect(db.friendTransactions.getSync(t.id)?.rev).toBe(2);
  });
});

describe('groups and expenses', () => {
  it('creates a group with you plus members and splits an expense', async () => {
    const g = ok(await repo.createGroup({ name: 'Trip', currency: 'EUR', members: [{ displayName: 'Lina', kind: 'friend' }] }, 'Sohaib'));
    const members = db.groupMembers.where('groupId').equals(g.id);
    const list = await members.toArray();
    expect(list.map((m) => m.displayName).sort()).toEqual(['Lina', 'Sohaib']);
    const you = list.find((m) => m.kind === 'you')!;
    const lina = list.find((m) => m.kind !== 'you')!;
    await repo.addExpense({
      groupId: g.id,
      type: 'expense',
      title: 'Dinner',
      occurredOn: '2026-12-10',
      currency: 'EUR',
      amountMinor: 6000,
      splitMethod: 'equal',
      payers: [{ memberId: you.id, amountMinor: 6000 }],
      splits: [
        { memberId: you.id, shareMinor: 3000 },
        { memberId: lina.id, shareMinor: 3000 },
      ],
    });
    expect(groupExpenses(data(), g.id)).toHaveLength(1);
    expect(yourGroupNet(data(), g.id)).toEqual({ EUR: 3000 });
  });

  it('refuses a duplicate group name', async () => {
    ok(await repo.createGroup({ name: 'Flat', currency: 'MAD', members: [] }, 'You'));
    expect((await repo.createGroup({ name: 'flat', currency: 'MAD', members: [] }, 'You')).ok).toBe(false);
  });
});

describe('backup', () => {
  it('exports and imports back the same data', async () => {
    await seedDemo('Sohaib', 'MAD');
    const bundle = await exportAll();
    const before = data();
    await resetApp();
    expect(db.friends.allSync()).toHaveLength(0);
    await importBundle(JSON.parse(JSON.stringify(bundle)), 'replace');
    const after = data();
    expect(after.friends.map((f) => f.id).sort()).toEqual(before.friends.map((f) => f.id).sort());
    expect(after.expenses).toHaveLength(before.expenses.length);
    expect(overallTotals(after)).toEqual(overallTotals(before));
  });

  it('merging the same backup twice adds nothing new', async () => {
    await seedDemo('Sohaib', 'MAD');
    const bundle = await exportAll();
    const counts = () => [db.friends.allSync().length, db.expenses.allSync().length];
    const before = counts();
    await importBundle(JSON.parse(JSON.stringify(bundle)), 'merge');
    expect(counts()).toEqual(before);
  });

  it('seeding the demo twice never makes duplicate names', async () => {
    await seedDemo('Sohaib', 'MAD');
    await seedDemo('Sohaib', 'MAD');
    const names = db.friends.allSync().map((f) => f.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });

  it('clearing friends removes their payments', async () => {
    await seedDemo('Sohaib', 'MAD');
    await clearFriends();
    expect(db.friends.allSync()).toHaveLength(0);
    expect(db.friendTransactions.allSync()).toHaveLength(0);
  });
});

describe('attachments', () => {
  it('keeps new files and removes dropped ones', async () => {
    const kept: string[] = [];
    const removed: string[] = [];
    setAttachmentFiles({
      keep: async (_src, id) => {
        kept.push(id);
        return `file:///app/attachments/${id}`;
      },
      remove: async (uri) => {
        removed.push(uri);
      },
    });
    const a = pendingFromPick({ uri: 'content://pick/1', name: 'r1.jpg', mime: 'image/jpeg', size: 10 });
    const b = pendingFromPick({ uri: 'content://pick/2', name: 'r2.jpg', mime: 'image/jpeg', size: 20 });
    await reconcileAttachments('expense', 'e1', [a, b]);
    expect((await listAttachments('expense', 'e1')).map((x) => x.uri)).toEqual([
      `file:///app/attachments/${a.id}`,
      `file:///app/attachments/${b.id}`,
    ]);
    await reconcileAttachments('expense', 'e1', [{ ...a, persisted: true }]);
    expect(await listAttachments('expense', 'e1')).toHaveLength(1);
    expect(removed).toEqual([`file:///app/attachments/${b.id}`]);
  });
});

describe('activity and reset', () => {
  it('keeps the newest entries and remembers when you last looked', async () => {
    await logActivity({ kind: 'friend.add', title: 'Added Sara' });
    expect(db.activity.allSync()).toHaveLength(1);
    expect(getLastSeen()).toBe(0);
    markActivitySeen();
    expect(getLastSeen()).toBeGreaterThan(0);
  });

  it('reset empties every table, settings included', async () => {
    await seedDemo('Sohaib', 'MAD');
    db.meta.putSync({ key: 'settings', value: { onboarded: true } });
    await resetApp();
    for (const t of ['friends', 'expenses', 'groups', 'meta', 'activity'] as const) {
      expect(await db[t].count()).toBe(0);
    }
  });
});
