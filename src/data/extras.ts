import { db } from './db';
import { uuidv7 } from '@/domain/ids';
import { MAX_CATEGORY_LABEL } from '@/domain/categories';
import type { AttachmentOwner, CustomCategory, EditChange, ExpenseTemplate } from '@/domain/types';

// ---------- Custom categories ----------
export async function addCustomCategory(label: string): Promise<CustomCategory> {
  const trimmed = label.trim().slice(0, MAX_CATEGORY_LABEL);
  const existing = await db.customCategories.filter((c) => c.label.toLowerCase() === trimmed.toLowerCase()).first();
  if (existing) return existing;
  const cat: CustomCategory = { key: `c_${uuidv7()}`, label: trimmed, createdAt: Date.now() };
  await db.customCategories.add(cat);
  return cat;
}
export async function deleteCustomCategory(key: string): Promise<void> {
  await db.customCategories.delete(key);
}

// ---------- Expense templates ----------
export interface TemplateInput {
  groupId: string;
  name: string;
  title?: string;
  category?: string;
  amountMinor?: number;
  splitMethod: ExpenseTemplate['splitMethod'];
  payers: ExpenseTemplate['payers'];
  splits: ExpenseTemplate['splits'];
}
export async function saveTemplate(input: TemplateInput): Promise<ExpenseTemplate> {
  const t: ExpenseTemplate = {
    id: uuidv7(),
    groupId: input.groupId,
    name: input.name.trim().slice(0, 40) || 'Template',
    splitMethod: input.splitMethod,
    payers: input.payers,
    splits: input.splits,
    createdAt: Date.now(),
    ...(input.title ? { title: input.title } : {}),
    ...(input.category ? { category: input.category } : {}),
    ...(input.amountMinor != null ? { amountMinor: input.amountMinor } : {}),
  };
  await db.expenseTemplates.add(t);
  return t;
}
export async function deleteTemplate(id: string): Promise<void> {
  await db.expenseTemplates.delete(id);
}

// ---------- Edit history (last 10 per entity) ----------
export async function recordEdit(
  entityType: AttachmentOwner,
  entityId: string,
  changes: EditChange[],
  by: string,
): Promise<void> {
  if (changes.length === 0) return;
  await db.editHistory.add({ id: uuidv7(), entityType, entityId, ts: Date.now(), by, changes });
  const all = await db.editHistory.whereCompound('entityType', 'entityId').equals([entityType, entityId]).sortBy('ts');
  if (all.length > 10) {
    await db.editHistory.bulkDelete(all.slice(0, all.length - 10).map((e) => e.id));
  }
}
