import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { removeDemo, seedDemo } from './dataio';
import { createFriend, createGroup } from './repos';
import { initials } from '@/shared/lib/avatar';

describe('demo data', () => {
  beforeEach(async () => {
    await db.deleteAll();
  });

  it('adds four friends and a trip, then removes only those', async () => {
    const mine = await createFriend({ name: 'Nadia' });
    const ids = await seedDemo('You', 'USD');
    expect(ids.friends).toHaveLength(4);
    expect(ids.groups).toHaveLength(1);
    expect((await db.activity.toArray()).some((a) => a.title === 'Added demo data')).toBe(true);

    const r = await removeDemo(ids);
    expect(r).toEqual({ removed: 5, kept: 0 });
    const live = (await db.friends.toArray()).filter((f) => !f.deletedAt).map((f) => f.name);
    expect(live).toEqual(['Nadia']);
    expect(mine.ok).toBe(true);
    expect((await db.groups.toArray()).every((g) => g.deletedAt)).toBe(true);
    expect((await db.expenses.toArray()).every((e) => e.deletedAt)).toBe(true);
  });

  it('keeps a demo friend that one of your own groups uses', async () => {
    const ids = await seedDemo('You', 'USD');
    const sara = (await db.friends.toArray()).find((f) => f.name === 'Sara')!;
    await createGroup({ name: 'Flat', currency: 'USD', members: [{ displayName: sara.name, kind: 'friend', linkedFriendId: sara.id }] }, 'You');
    const r = await removeDemo(ids);
    expect(r.kept).toBe(1);
    expect((await db.friends.get(sara.id))?.deletedAt).toBeFalsy();
  });
});

describe('initials', () => {
  it('shows ME for you, so it never matches a Youssef', () => {
    expect(initials('You')).toBe('ME');
    expect(initials('Youssef')).toBe('YO');
    expect(initials('Sara Smith')).toBe('SS');
  });
});
