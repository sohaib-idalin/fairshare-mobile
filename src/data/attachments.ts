import { db } from './db';
import { uuidv7 } from '@/domain/ids';
import type { Attachment, AttachmentMeta, AttachmentOwner } from '@/domain/types';

export const MAX_ATTACHMENTS = 5;
export const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB per file, after the image is shrunk

/**
 * Where attachment files live. The app plugs in the phone's file system at
 * start (lib/attachmentFiles); tests plug in a fake. Files never leave the
 * phone unless the user turns on cloud sync.
 */
export interface AttachmentFiles {
  /** Copy a picked file into the app's own folder; returns the kept copy's uri. */
  keep(sourceUri: string, id: string, mime: string): Promise<string>;
  remove(uri: string): Promise<void>;
}

let files: AttachmentFiles = {
  keep: async (sourceUri) => sourceUri,
  remove: async () => {},
};

export function setAttachmentFiles(f: AttachmentFiles): void {
  files = f;
}

/** A picked attachment held in a form until the expense or payment is saved. */
export interface PendingAttachment {
  id: string;
  name: string;
  mime: string;
  size: number;
  width?: number;
  height?: number;
  /** The picked file (not yet kept) or, once persisted, the kept copy. */
  uri: string;
  /** True once saved (editing an entry that already had it). */
  persisted?: boolean;
}

/** Wraps a picked (and, for images, already shrunk) file as a pending attachment. */
export function pendingFromPick(p: {
  uri: string;
  name?: string | null;
  mime?: string | null;
  size?: number | null;
  width?: number;
  height?: number;
}): PendingAttachment {
  return {
    id: uuidv7(),
    name: p.name || 'attachment',
    mime: p.mime || 'application/octet-stream',
    size: p.size ?? 0,
    ...(p.width != null ? { width: p.width } : {}),
    ...(p.height != null ? { height: p.height } : {}),
    uri: p.uri,
  };
}

function ownedBy(ownerType: AttachmentOwner, ownerId: string) {
  return db.attachments.whereCompound('ownerType', 'ownerId').equals([ownerType, ownerId]);
}

export async function listAttachments(ownerType: AttachmentOwner, ownerId: string): Promise<AttachmentMeta[]> {
  const rows = await ownedBy(ownerType, ownerId).toArray();
  return rows.sort((a, b) => a.createdAt - b.createdAt);
}

export function getAttachment(id: string): Promise<Attachment | undefined> {
  return db.attachments.get(id);
}

/** An entry's attachments as pending ones, for its edit form. */
export async function loadPendingForOwner(ownerType: AttachmentOwner, ownerId: string): Promise<PendingAttachment[]> {
  const rows = await listAttachments(ownerType, ownerId);
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    mime: r.mime,
    size: r.size,
    ...(r.width != null ? { width: r.width } : {}),
    ...(r.height != null ? { height: r.height } : {}),
    uri: r.uri,
    persisted: true,
  }));
}

/**
 * Make an entry's attachments exactly `desired`: drop the removed ones (and
 * their files), keep copies of the new ones. Called right after the entry is saved.
 */
export async function reconcileAttachments(
  ownerType: AttachmentOwner,
  ownerId: string,
  desired: PendingAttachment[],
): Promise<void> {
  const existing = await ownedBy(ownerType, ownerId).toArray();
  const keep = new Set(desired.filter((d) => d.persisted).map((d) => d.id));
  const toDelete = existing.filter((r) => !keep.has(r.id));
  const toAdd: Attachment[] = [];
  for (const d of desired.filter((x) => !x.persisted)) {
    const uri = await files.keep(d.uri, d.id, d.mime);
    toAdd.push({
      id: d.id,
      ownerType,
      ownerId,
      name: d.name,
      mime: d.mime,
      size: d.size,
      ...(d.width != null ? { width: d.width } : {}),
      ...(d.height != null ? { height: d.height } : {}),
      uri,
      createdAt: Date.now(),
    });
  }
  await db.transaction('rw', db.attachments, async () => {
    if (toDelete.length) await db.attachments.bulkDelete(toDelete.map((r) => r.id));
    if (toAdd.length) await db.attachments.bulkAdd(toAdd);
  });
  await Promise.all(toDelete.map((r) => files.remove(r.uri).catch(() => {})));
}

/** Delete every attachment of an entry, files included (used when it is purged). */
export async function purgeAttachmentsFor(ownerType: AttachmentOwner, ownerId: string): Promise<void> {
  const rows = await ownedBy(ownerType, ownerId).toArray();
  await ownedBy(ownerType, ownerId).delete();
  await Promise.all(rows.map((r) => files.remove(r.uri).catch(() => {})));
}

/** Delete every attachment file (used by reset and by a replacing import). */
export async function removeAllAttachmentFiles(): Promise<void> {
  const rows = await db.attachments.toArray();
  await Promise.all(rows.map((r) => files.remove(r.uri).catch(() => {})));
}
