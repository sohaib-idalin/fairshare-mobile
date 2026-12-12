import type { FairShareDB } from '@/data/db';
import { uuidv7 } from '@/domain/ids';
import type { Envelope } from '@/domain/types';

/**
 * Gives a friend or group (and everything under it) fresh ids before it goes
 * back into a cloud tier.
 *
 * Once a row has been in the cloud, its id stays there: as a tombstone after
 * "Make local-only", as an unlinked pair after unlinking, or as a live group
 * that other members keep using after you leave. Pushing the same id again
 * would collide with that row (the tombstone wins, the unlinked pair can't be
 * invited to, the group insert fails). So a row that `toLocal` marked with
 * `cloudRetired` is re-keyed on its next promotion. Rows that were never in
 * the cloud keep their ids.
 */

function fresh<T extends Envelope & { id: string }>(row: T, id: string): T {
  const { cloudRetired: _drop, ...rest } = row;
  return { ...(rest as T), id };
}

/** Re-keys a friend and its transactions. Returns the friend's new id. */
export async function rekeyFriend(db: FairShareDB, friendId: string): Promise<string> {
  const newId = uuidv7();
  await db.transaction('rw', [db.friends, db.friendTransactions, db.groupMembers, db.attachments, db.editHistory], async () => {
    const f = await db.friends.get(friendId);
    if (!f) throw new Error('Friend not found');
    const txns = await db.friendTransactions.where('friendId').equals(friendId).toArray();
    const txMap = new Map(txns.map((t) => [t.id, uuidv7()] as const));
    await db.friends.put(fresh(f, newId));
    await db.friends.delete(friendId);
    await db.friendTransactions.bulkPut(txns.map((t) => ({ ...fresh(t, txMap.get(t.id)!), friendId: newId })));
    await db.friendTransactions.bulkDelete([...txMap.keys()]);
    await db.groupMembers.where('linkedFriendId').equals(friendId).modify({ linkedFriendId: newId });
    await remapOwners(db, 'friendTxn', txMap);
  });
  return newId;
}

/** Re-keys a group, its members, expenses and templates. Returns the group's new id. */
export async function rekeyGroup(db: FairShareDB, groupId: string): Promise<string> {
  const newId = uuidv7();
  await db.transaction('rw', [db.groups, db.groupMembers, db.expenses, db.comments, db.expenseTemplates, db.attachments, db.editHistory], async () => {
    const g = await db.groups.get(groupId);
    if (!g) throw new Error('Group not found');
    const members = await db.groupMembers.where('groupId').equals(groupId).toArray();
    const exps = await db.expenses.where('groupId').equals(groupId).toArray();
    const memberMap = new Map(members.map((m) => [m.id, uuidv7()] as const));
    const expMap = new Map(exps.map((e) => [e.id, uuidv7()] as const));
    const mid = (id: string) => memberMap.get(id) ?? id;

    await db.groups.put(fresh(g, newId));
    await db.groups.delete(groupId);
    await db.groupMembers.bulkPut(members.map((m) => ({ ...fresh(m, memberMap.get(m.id)!), groupId: newId })));
    await db.groupMembers.bulkDelete([...memberMap.keys()]);
    await db.expenses.bulkPut(
      exps.map((e) => ({
        ...fresh(e, expMap.get(e.id)!),
        groupId: newId,
        payers: e.payers.map((p) => ({ ...p, memberId: mid(p.memberId) })),
        splits: e.splits.map((s) => ({ ...s, memberId: mid(s.memberId) })),
      })),
    );
    await db.expenses.bulkDelete([...expMap.keys()]);
    await db.comments.where('groupId').equals(groupId).delete();
    await db.expenseTemplates.where('groupId').equals(groupId).modify((t) => {
      t.groupId = newId;
      t.payers = t.payers.map((p) => ({ ...p, memberId: mid(p.memberId) }));
      t.splits = t.splits.map((s) => ({ ...s, memberId: mid(s.memberId) }));
    });
    await remapOwners(db, 'expense', expMap);
  });
  return newId;
}

async function remapOwners(db: FairShareDB, ownerType: 'friendTxn' | 'expense', map: Map<string, string>): Promise<void> {
  if (!map.size) return;
  const ids = [...map.keys()];
  await db.attachments.where('ownerId').anyOf(ids).modify((a) => {
    if (a.ownerType === ownerType) a.ownerId = map.get(a.ownerId)!;
  });
  await db.editHistory.where('[entityType+entityId]').anyOf(ids.map((id) => [ownerType, id])).modify((h) => {
    h.entityId = map.get(h.entityId)!;
  });
}
