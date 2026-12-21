import { describe, expect, it } from 'vitest';
import { openTestStore } from './testdb';
import { MIGRATIONS } from './migrations';
import { migrate } from './store';
import type { Friend } from '@/domain/types';

const env = {
  createdAt: '2026-12-12T00:00:00.000Z',
  updatedAt: 1,
  serverUpdatedAt: null,
  deletedAt: null,
  rev: 1,
  lastEditedBy: { deviceId: 'd', displayName: 'You' },
  tier: 'local' as const,
};

describe('store', () => {
  it('runs every migration once', () => {
    const s = openTestStore();
    expect(migrate(s.db)).toBe(MIGRATIONS.length);
  });
  it('gives back the same friend it was given, with no null fields', async () => {
    const s = openTestStore();
    const f: Friend = { id: 'f1', name: 'Karim', archived: false, pinned: true, ...env };
    await s.friends.add(f);
    const back = await s.friends.get('f1');
    expect(back).toEqual({ ...f, serverUpdatedAt: undefined, deletedAt: undefined } as unknown as Friend);
    expect(back && 'note' in back).toBe(false);
  });
  it('put replaces the whole row', async () => {
    const s = openTestStore();
    await s.friends.add({ id: 'f1', name: 'Karim', note: 'old', archived: false, pinned: false, ...env });
    await s.friends.put({ id: 'f1', name: 'Karim B', archived: false, pinned: false, ...env });
    const back = await s.friends.get('f1');
    expect(back?.name).toBe('Karim B');
    expect(back?.note).toBeUndefined();
  });
  it('finds rows by an indexed column and rolls back a failed transaction', async () => {
    const s = openTestStore();
    await s.groupMembers.add({ id: 'm1', groupId: 'g1', displayName: 'You', kind: 'you', defaultWeight: 1, role: 'owner', ...env });
    expect((await s.groupMembers.where('groupId').equals('g1').toArray()).map((m) => m.id)).toEqual(['m1']);
    await expect(
      s.transaction(async () => {
        await s.groupMembers.delete('m1');
        throw new Error('stop');
      }),
    ).rejects.toThrow('stop');
    expect(await s.groupMembers.get('m1')).toBeDefined();
  });
  it('counts, counts above a value and reads the newest rows in SQL', async () => {
    const s = openTestStore();
    for (let i = 1; i <= 5; i++) await s.activity.add({ id: `a${i}`, ts: i * 10, kind: 'friend.add', title: `Entry ${i}` });
    expect(s.activity.countSync()).toBe(5);
    expect(s.activity.countAboveSync('ts', 30)).toBe(2);
    expect(s.activity.latestSync('ts', 2).map((a) => a.id)).toEqual(['a5', 'a4']);
    expect(s.activity.latestSync('ts', 10)).toHaveLength(5);
    expect(s.activity.where('kind').equals('friend.add').pluckSync('id').sort()).toEqual(['a1', 'a2', 'a3', 'a4', 'a5']);
  });
});
