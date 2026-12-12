/**
 * Name uniqueness — friends and groups.
 *
 * Two friends, or two groups, may not share a name. The rule exists because a
 * name is the only thing that identifies a person or group in a picker, a
 * balance row, a settle-up sheet or a PDF statement: two identical rows there
 * are indistinguishable, and picking the wrong one moves real money.
 *
 * There is ONE definition of "the same name" and it lives here, so the form
 * validation the user sees and the repository guard that actually enforces it
 * can never disagree.
 */

/** A row this module can compare: anything with an id, a name and a tombstone. */
export interface Named {
  id: string;
  name: string;
  deletedAt?: string | null;
}

/**
 * The comparison key for a name.
 *
 * Case-insensitive ("sara" is Sara), whitespace-collapsed ("Sara  M" is
 * "Sara M"), and Unicode-normalised so a composed "é" and a decomposed "e +
 * ́" — which look identical on screen — compare equal.
 */
export function normalizeName(name: string): string {
  return name.normalize('NFC').replace(/\s+/g, ' ').trim().toLocaleLowerCase();
}

/**
 * The row already using `name`, or undefined when the name is free.
 *
 * Tombstoned rows are ignored, so a name is reusable once its owner is in
 * Trash — restoring that row is guarded separately, which is where the
 * conflict actually has to be resolved.
 */
export function findNameConflict<T extends Named>(
  rows: T[],
  name: string,
  exceptId?: string,
): T | undefined {
  const target = normalizeName(name);
  if (!target) return undefined;
  return rows.find((r) => !r.deletedAt && r.id !== exceptId && normalizeName(r.name) === target);
}

/** True when `name` is already taken by another row. */
export function isNameTaken<T extends Named>(rows: T[], name: string, exceptId?: string): boolean {
  return findNameConflict(rows, name, exceptId) !== undefined;
}

/**
 * A free variant of `desired`, suffixed " (2)", " (3)", … as needed.
 *
 * For BULK paths only — importing a backup and seeding demo data. Those must
 * not fail on a name clash and must not silently break the invariant, so they
 * disambiguate and report how many rows they renamed. Interactive create/rename
 * never calls this: there the user is told and picks their own name.
 */
export function uniqueName<T extends Named>(rows: T[], desired: string, exceptId?: string): string {
  const base = desired.trim() || 'Untitled';
  if (!isNameTaken(rows, base, exceptId)) return base;
  for (let n = 2; n < 10_000; n++) {
    const candidate = `${base} (${n})`;
    if (!isNameTaken(rows, candidate, exceptId)) return candidate;
  }
  /* c8 ignore next */
  return `${base} (${Date.now()})`;
}

/** The message shown when a friend name is taken. */
export function friendNameTakenMessage(name: string): string {
  return `You already have a friend named “${name.trim()}”.`;
}

/** The message shown when a group name is taken. */
export function groupNameTakenMessage(name: string): string {
  return `You already have a group named “${name.trim()}”.`;
}
