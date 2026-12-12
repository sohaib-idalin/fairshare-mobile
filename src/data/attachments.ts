import { db } from './db';
import type { Attachment, AttachmentMeta, AttachmentOwner } from '@/domain/types';

export const MAX_ATTACHMENTS = 5;
export const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB per file (post-compression guard)

/** A not-yet-persisted attachment held in a form's local state. */
export interface PendingAttachment {
  id: string;
  name: string;
  mime: string;
  size: number;
  width?: number;
  height?: number;
  uri: string;
  /** True once written to the store (editing an entity that already had it). */
  persisted?: boolean;
}

/**
 * Called with the uris of attachments that were removed, so the platform layer
 * can delete the files. Set by src/platform/files.ts; tests leave it unset.
 */
let onFilesRemoved: ((uris: string[]) => void) | null = null;
export function setAttachmentFileRemover(fn: (uris: string[]) => void): void {
  onFilesRemoved = fn;
}

export async function listAttachments(ownerType: AttachmentOwner, ownerId: string): Promise<AttachmentMeta[]> {
  const rows = await db.attachments.where('[ownerType+ownerId]').equals([ownerType, ownerId]).toArray();
  return rows.map(({ uri: _uri, ...meta }) => meta).sort((a, b) => a.createdAt - b.createdAt);
}

/** Load a persisted attachment (with its file location) by id. */
export function getAttachment(id: string): Promise<Attachment | undefined> {
  return db.attachments.get(id);
}

/** Load an entity's attachments as editable PendingAttachments. */
export async function loadPendingForOwner(ownerType: AttachmentOwner, ownerId: string): Promise<PendingAttachment[]> {
  const rows = await db.attachments.where('[ownerType+ownerId]').equals([ownerType, ownerId]).toArray();
  return rows
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((r) => ({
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
 * Reconcile an entity's attachments to exactly `desired`: delete removed ones,
 * insert new (non-persisted) ones. Called right after the owning entity is saved.
 */
export async function reconcileAttachments(ownerType: AttachmentOwner, ownerId: string, desired: PendingAttachment[]): Promise<void> {
  const existing = await db.attachments.where('[ownerType+ownerId]').equals([ownerType, ownerId]).toArray();
  const keep = new Set(desired.filter((d) => d.persisted).map((d) => d.id));
  const removed = existing.filter((a) => !keep.has(a.id));
  const toAdd: Attachment[] = desired
    .filter((d) => !d.persisted)
    .map((d) => ({
      id: d.id,
      ownerType,
      ownerId,
      name: d.name,
      mime: d.mime,
      size: d.size,
      ...(d.width != null ? { width: d.width } : {}),
      ...(d.height != null ? { height: d.height } : {}),
      uri: d.uri,
      createdAt: Date.now(),
    }));
  await db.transaction('rw', db.attachments, async () => {
    if (removed.length) await db.attachments.bulkDelete(removed.map((a) => a.id));
    if (toAdd.length) await db.attachments.bulkAdd(toAdd);
  });
  if (removed.length) onFilesRemoved?.(removed.map((a) => a.uri));
}

/** Delete every attachment belonging to an entity (used on hard purge). */
export async function purgeAttachmentsFor(ownerType: AttachmentOwner, ownerId: string): Promise<void> {
  const rows = await db.attachments.where('[ownerType+ownerId]').equals([ownerType, ownerId]).toArray();
  await db.attachments.bulkDelete(rows.map((a) => a.id));
  if (rows.length) onFilesRemoved?.(rows.map((a) => a.uri));
}
