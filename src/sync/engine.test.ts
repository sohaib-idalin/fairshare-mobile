import { describe, expect, it } from 'vitest';
import type { FairShareDB } from '@/data/db';
import { openTestStore } from '@/data/testdb';
import type { Envelope, Expense, Friend, FriendTransaction, Group, GroupMember, Tier } from '@/domain/types';
import { directFriendNet, groupMemberNets } from '@/domain/balance';
import { collectPending, demoteFriend, pull, push, uniqueName } from './engine';
import { rekeyFriend } from './rekey';
import { privateFriendOut } from './wire';
import { FakeServer } from './testing/fakeServer';
import type { WireContext } from './wire';

const ALICE = '11111111-1111-4111-8111-111111111111';
const BOB = '22222222-2222-4222-8222-222222222222';

/** SQLite leaves empty columns out of a row; put the envelope's nulls back for comparisons. */
function filled<T extends object | undefined>(row: T) {
  const r = row as Record<string, unknown>;
  return { ...r, deletedAt: r.deletedAt ?? null, serverUpdatedAt: r.serverUpdatedAt ?? null };
}

/** Each device is its own in-memory database. */
function device(): FairShareDB {
  return openTestStore();
}

let clock = 1_000;
function env(tier: Tier, device = 'dev-a'): Envelope {
  clock += 1;
  return {
    createdAt: new Date(clock).toISOString(),
    updatedAt: clock,
    serverUpdatedAt: null,
    deletedAt: null,
    rev: 1,
    lastEditedBy: { deviceId: device, displayName: 'Tester' },
    tier,
  };
}
function touch<T extends Envelope>(row: T, patch: Partial<T> = {}): T {
  clock += 1;
  return { ...row, ...patch, updatedAt: clock, rev: row.rev + 1 };
}

const ctx = (uid: string, name: string, deviceId: string): WireContext => ({ uid, displayName: name, deviceId });
const aliceCtx = ctx(ALICE, 'Alice', 'alice-phone');
const aliceLaptop = ctx(ALICE, 'Alice', 'alice-laptop');
const bobCtx = ctx(BOB, 'Bob', 'bob-phone');

const friend = (id: string, name: string, tier: Tier): Friend => ({ id, name, archived: false, pinned: false, ...env(tier) });
const txn = (id: string, friendId: string, type: FriendTransaction['type'], amountMinor: number, tier: Tier): FriendTransaction => ({
  id, friendId, type, amountMinor, currency: 'MAD', occurredOn: '2026-12-10', ...env(tier),
});

describe('uniqueName', () => {
  it('adds a number only when the name is taken', () => {
    expect(uniqueName(['Bob'], 'Sara')).toBe('Sara');
    expect(uniqueName(['sara', 'Sara (2)'], 'Sara')).toBe('Sara (3)');
  });
});

describe('private tier', () => {
  it('pushes from one device and arrives on another with the same ids', async () => {
    const server = new FakeServer();
    const phone = device();
    const laptop = device();
    await phone.friends.add(friend('f1', 'Sara', 'private'));
    await phone.friendTransactions.add(txn('t1', 'f1', 'give', 2500, 'private'));
    await phone.friends.add(friend('f2', 'Local only', 'local'));

    expect((await collectPending(phone, aliceCtx)).map((p) => p.op.entity)).toEqual(['private_friend', 'private_txn']);
    const s = await push(phone, server.transport(ALICE), aliceCtx);
    expect(s).toMatchObject({ applied: 2, failed: 0, remaining: 0 });
    expect((await phone.friends.get('f1'))!.serverUpdatedAt).not.toBeNull();

    await pull(laptop, server.transport(ALICE), aliceLaptop);
    expect((await laptop.friends.get('f1'))!.name).toBe('Sara');
    expect((await laptop.friendTransactions.get('t1'))!.amountMinor).toBe(2500);
    expect(await laptop.friends.get('f2')).toBeUndefined();
    expect(await collectPending(laptop, aliceLaptop)).toHaveLength(0);
  });

  it('coalesces several edits into one push', async () => {
    const server = new FakeServer();
    const phone = device();
    let t = txn('t1', 'f1', 'give', 100, 'private');
    await phone.friends.add(friend('f1', 'Sara', 'private'));
    await phone.friendTransactions.add(t);
    await push(phone, server.transport(ALICE), aliceCtx);
    t = (await phone.friendTransactions.get('t1'))!;
    t = touch(t, { amountMinor: 200 });
    t = touch(t, { amountMinor: 300 });
    await phone.friendTransactions.put(t);
    const pending = await collectPending(phone, aliceCtx);
    expect(pending).toHaveLength(1);
    expect(pending[0]!.op.row.amount_minor).toBe(300);
  });

  it('resolves a concurrent edit by last writer and keeps the loser in history', async () => {
    const server = new FakeServer();
    const phone = device();
    const laptop = device();
    await phone.friends.add(friend('f1', 'Sara', 'private'));
    await phone.friendTransactions.add(txn('t1', 'f1', 'give', 100, 'private'));
    await push(phone, server.transport(ALICE), aliceCtx);
    await pull(laptop, server.transport(ALICE), aliceLaptop);

    // Laptop edits first (older clock), phone edits later; laptop pushes first.
    await laptop.friendTransactions.put(touch((await laptop.friendTransactions.get('t1'))!, { amountMinor: 111 }));
    await phone.friendTransactions.put(touch((await phone.friendTransactions.get('t1'))!, { amountMinor: 222 }));
    await push(laptop, server.transport(ALICE), aliceLaptop);
    const s = await push(phone, server.transport(ALICE), aliceCtx);
    expect(s.applied).toBe(1); // phone's clock is newer → it wins the concurrent write

    const s2 = await push(laptop, server.transport(ALICE), aliceLaptop);
    expect(s2.applied).toBe(0);
    await pull(laptop, server.transport(ALICE), aliceLaptop);
    expect((await laptop.friendTransactions.get('t1'))!.amountMinor).toBe(222);
  });

  it('lets a delete beat a later edit and records the conflict', async () => {
    const server = new FakeServer();
    const phone = device();
    const laptop = device();
    await phone.friends.add(friend('f1', 'Sara', 'private'));
    await phone.friendTransactions.add(txn('t1', 'f1', 'give', 100, 'private'));
    await push(phone, server.transport(ALICE), aliceCtx);
    await pull(laptop, server.transport(ALICE), aliceLaptop);

    await phone.friendTransactions.put(touch((await phone.friendTransactions.get('t1'))!, { deletedAt: new Date().toISOString() }));
    await push(phone, server.transport(ALICE), aliceCtx);
    await laptop.friendTransactions.put(touch((await laptop.friendTransactions.get('t1'))!, { amountMinor: 999 }));
    const s = await push(laptop, server.transport(ALICE), aliceLaptop);
    expect(s.rejected).toBe(1);
    const t = (await laptop.friendTransactions.get('t1'))!;
    expect(t.deletedAt).not.toBeNull();
    expect(t.amountMinor).toBe(100);
    expect(await laptop.activity.where('kind').equals('sync.conflict').count()).toBe(1);
    expect(await laptop.editHistory.where('entityId').equals('t1').count()).toBe(1);
    expect(await collectPending(laptop, aliceLaptop)).toHaveLength(0);
  });

  it('does not overwrite a pending local edit when pulling', async () => {
    const server = new FakeServer();
    const phone = device();
    const laptop = device();
    await phone.friends.add(friend('f1', 'Sara', 'private'));
    await push(phone, server.transport(ALICE), aliceCtx);
    await pull(laptop, server.transport(ALICE), aliceLaptop);
    await phone.friends.put(touch((await phone.friends.get('f1'))!, { note: 'from phone' }));
    await push(phone, server.transport(ALICE), aliceCtx);
    await laptop.friends.put(touch((await laptop.friends.get('f1'))!, { name: 'Sara M' }));
    const s = await pull(laptop, server.transport(ALICE), aliceLaptop);
    expect(s.skipped).toBe(1);
    expect((await laptop.friends.get('f1'))!.name).toBe('Sara M');
  });

  it('parks a rejected-by-rules write until the row changes again', async () => {
    const server = new FakeServer();
    const phone = device();
    const g: Group = { id: 'g1', name: 'Trip', currency: 'MAD', archived: false, pinned: false, ...env('shared') };
    const you: GroupMember = { id: 'm1', groupId: 'g1', displayName: 'Alice', kind: 'you', defaultWeight: 1, role: 'owner', uid: ALICE, ...env('shared') };
    const bad: Expense = {
      id: 'e1', groupId: 'g1', type: 'expense', title: 'Taxi', occurredOn: '2026-12-10', currency: 'MAD',
      amountMinor: 100, splitMethod: 'equal', payers: [{ memberId: 'm1', amountMinor: 100 }],
      splits: [{ memberId: 'm1', shareMinor: 90 }], ...env('shared'),
    };
    await phone.groups.add(g);
    await phone.groupMembers.add(you);
    await phone.expenses.add(bad);
    const s = await push(phone, server.transport(ALICE), aliceCtx);
    expect(s).toMatchObject({ applied: 2, failed: 1 });
    expect((await phone.outbox.get('expense:e1'))).toMatchObject({ status: 'failed', code: '23514' });
    expect(await collectPending(phone, aliceCtx)).toHaveLength(0);

    await phone.expenses.put(touch(bad, { splits: [{ memberId: 'm1', shareMinor: 100 }] }));
    const s2 = await push(phone, server.transport(ALICE), aliceCtx);
    expect(s2.applied).toBe(1);
    expect(await phone.outbox.get('expense:e1')).toBeUndefined();
  });

  it('surfaces a dropped connection to the caller and keeps the edit queued', async () => {
    const server = new FakeServer();
    const phone = device();
    await phone.friends.add(friend('f1', 'Sara', 'private'));
    server.offline = true;
    await expect(push(phone, server.transport(ALICE), aliceCtx)).rejects.toThrow();
    expect(await collectPending(phone, aliceCtx)).toHaveLength(1);
    server.offline = false;
    expect((await push(phone, server.transport(ALICE), aliceCtx)).applied).toBe(1);
  });
});

describe('shared friend pair', () => {
  it('shows the same balance from both seats, mirrored', async () => {
    const server = new FakeServer();
    const alice = device();
    const bob = device();
    await alice.friends.add({ ...friend('p1', 'Bobby', 'shared'), pairSlot: 'a', pairStatus: 'pending' });
    await alice.friendTransactions.add(txn('t1', 'p1', 'give', 3000, 'shared')); // Alice paid 30
    await alice.friendTransactions.add({ ...txn('t2', 'p1', 'settlement', 1000, 'shared'), settlementPayer: 'friend' });
    await push(alice, server.transport(ALICE), aliceCtx);
    expect((await alice.friends.get('p1'))!.pairSlot).toBe('a');

    server.redeemPair(BOB, 'p1', 'Bob');
    await pull(bob, server.transport(BOB), bobCtx);
    const onBob = (await bob.friends.get('p1'))!;
    expect(onBob).toMatchObject({ name: 'Alice', pairSlot: 'b', pairStatus: 'active', tier: 'shared' });
    const bobTxns = await bob.friendTransactions.toArray();
    expect(bobTxns.find((t) => t.id === 't1')!.type).toBe('receive');
    expect(bobTxns.find((t) => t.id === 't2')).toMatchObject({ type: 'settlement', settlementPayer: 'you' });

    await pull(alice, server.transport(ALICE), aliceCtx);
    expect((await alice.friends.get('p1'))!).toMatchObject({ name: 'Bobby', peerName: 'Bob', pairStatus: 'active' });

    const aNet = directFriendNet(await alice.friendTransactions.toArray());
    const bNet = directFriendNet(await bob.friendTransactions.toArray());
    expect(aNet.MAD).toBe(2000);
    expect(bNet.MAD).toBe(-2000);

    // Bob records a payment from his seat; Alice sees it from hers.
    await bob.friendTransactions.add(txn('t3', 'p1', 'give', 500, 'shared'));
    await push(bob, server.transport(BOB), bobCtx);
    await pull(alice, server.transport(ALICE), aliceCtx);
    expect((await alice.friendTransactions.get('t3'))!.type).toBe('receive');
    expect(directFriendNet(await alice.friendTransactions.toArray()).MAD).toBe(1500);
  });

  it('keeps a local copy when the pair is unlinked', async () => {
    const server = new FakeServer();
    const alice = device();
    const bob = device();
    await alice.friends.add({ ...friend('p1', 'Bob', 'shared'), pairSlot: 'a', pairStatus: 'pending' });
    await alice.friendTransactions.add(txn('t1', 'p1', 'give', 3000, 'shared'));
    await push(alice, server.transport(ALICE), aliceCtx);
    server.redeemPair(BOB, 'p1', 'Bob');
    await pull(bob, server.transport(BOB), bobCtx);
    server.unlinkPair('p1');
    const s = await pull(bob, server.transport(BOB), bobCtx);
    expect(s.demoted).toEqual(['Alice']);
    expect(filled(await bob.friends.get('p1'))).toMatchObject({ tier: 'local', serverUpdatedAt: null, pairStatus: 'unlinked' });
    expect((await bob.friendTransactions.get('t1'))!.tier).toBe('local');
    expect(await collectPending(bob, bobCtx)).toHaveLength(0);
  });
});

describe('shared group', () => {
  it('arrives on a joiner with their seat as "you" and the others linked to friends', async () => {
    const server = new FakeServer();
    const alice = device();
    const bob = device();
    const g: Group = { id: 'g1', name: 'Flat', currency: 'EUR', archived: false, pinned: true, ...env('shared') };
    const ma: GroupMember = { id: 'ma', groupId: 'g1', displayName: 'Alice', kind: 'you', defaultWeight: 1, role: 'owner', uid: ALICE, ...env('shared') };
    const mb: GroupMember = { id: 'mb', groupId: 'g1', displayName: 'Bob', kind: 'friend', linkedFriendId: 'fb', defaultWeight: 1, role: 'member', uid: null, ...env('shared') };
    const e: Expense = {
      id: 'e1', groupId: 'g1', type: 'expense', title: 'Groceries', occurredOn: '2026-12-10', currency: 'EUR',
      amountMinor: 4000, splitMethod: 'equal', payers: [{ memberId: 'ma', amountMinor: 4000 }],
      splits: [{ memberId: 'ma', shareMinor: 2000 }, { memberId: 'mb', shareMinor: 2000 }], ...env('shared'),
    };
    await alice.groups.add(g);
    await alice.groupMembers.bulkAdd([ma, mb]);
    await alice.expenses.add(e);
    const s = await push(alice, server.transport(ALICE), aliceCtx);
    expect(s).toMatchObject({ applied: 4, failed: 0 });
    expect(server.rows.member.get('mb')!.linkedFriendId).toBeUndefined();

    await bob.friends.add(friend('bob-own', 'Alice', 'local')); // Bob already knows an "Alice"
    server.claimSeat(BOB, 'mb');
    await pull(bob, server.transport(BOB), bobCtx);
    const members = await bob.groupMembers.toArray();
    expect(members.find((m) => m.id === 'mb')).toMatchObject({ kind: 'you', uid: BOB });
    expect(members.find((m) => m.id === 'ma')).toMatchObject({ kind: 'friend', linkedFriendId: 'bob-own' });
    expect((await bob.groups.get('g1'))!.pinned).toBe(false);

    const nets = groupMemberNets(await bob.expenses.toArray());
    expect(nets.mb!.EUR).toBe(-2000);

    // Bob edits the expense; Alice sees it and her local link survives.
    await bob.expenses.put(touch((await bob.expenses.get('e1'))!, { title: 'Food' }));
    await push(bob, server.transport(BOB), bobCtx);
    await pull(alice, server.transport(ALICE), aliceCtx);
    expect((await alice.expenses.get('e1'))!.title).toBe('Food');
    expect((await alice.groupMembers.get('mb'))!.linkedFriendId).toBe('fb');
    expect((await alice.groups.get('g1'))!.pinned).toBe(true);
  });
});

describe('paging', () => {
  it('reads every page when many rows land inside the overlap window', async () => {
    const server = new FakeServer();
    server.pageLimit = 50;
    const phone = device();
    const laptop = device();
    await pull(laptop, server.transport(ALICE), aliceLaptop); // laptop already has a cursor
    await phone.friends.add(friend('f1', 'Sara', 'private'));
    for (let i = 0; i < 120; i++) await phone.friendTransactions.add(txn(`t${i}`, 'f1', 'give', 100 + i, 'private'));
    await push(phone, server.transport(ALICE), aliceCtx);
    await pull(laptop, server.transport(ALICE), aliceLaptop);
    expect(await laptop.friendTransactions.count()).toBe(120);
  });
});

describe('moving back into the cloud', () => {
  it('ignores the old cloud copy and re-keys before syncing again', async () => {
    const server = new FakeServer();
    const phone = device();
    await phone.friends.add(friend('f1', 'Sara', 'private'));
    await phone.friendTransactions.add(txn('t1', 'f1', 'give', 900, 'private'));
    await push(phone, server.transport(ALICE), aliceCtx);

    // "Make local-only": tombstone in the cloud, local copy kept.
    const f = (await phone.friends.get('f1'))!;
    await server.transport(ALICE).push([{ entity: 'private_friend', id: 'f1', base: new Date(f.serverUpdatedAt!).toISOString(),
      row: { ...privateFriendOut(f), deleted_at: new Date().toISOString(), updated_at: f.updatedAt + 1, rev: f.rev + 1 } }]);
    await demoteFriend(phone, 'f1');
    await pull(phone, server.transport(ALICE), aliceCtx);
    expect(filled(await phone.friends.get('f1'))).toMatchObject({ tier: 'local', deletedAt: null, cloudRetired: true });

    // "Sync to my account" again: fresh ids, so the tombstone can't win.
    const id = await rekeyFriend(phone, 'f1');
    expect(id).not.toBe('f1');
    expect(await phone.friends.get('f1')).toBeUndefined();
    const moved = await phone.friendTransactions.where('friendId').equals(id).toArray();
    expect(moved).toHaveLength(1);
    expect(moved[0]!.id).not.toBe('t1');
    const nf = (await phone.friends.get(id))!;
    await phone.friends.put({ ...nf, tier: 'private' });
    await phone.friendTransactions.put({ ...moved[0]!, tier: 'private' });
    const s = await push(phone, server.transport(ALICE), aliceCtx);
    expect(s).toMatchObject({ applied: 2, failed: 0 });
    await pull(phone, server.transport(ALICE), aliceCtx);
    expect(filled(await phone.friends.get(id))).toMatchObject({ deletedAt: null, tier: 'private' });
  });
});
