import { create } from 'zustand';
import type { PendingAttachment } from '@/data/attachments';

/** The open quick-add flow. Pickers ask which friend or group before the form opens. */
export type QuickAddFlow =
  | null
  | { type: 'pickFriend' }
  | { type: 'pickGroup'; receipts?: PendingAttachment[] }
  | { type: 'newFriend' }
  | { type: 'newGroup' }
  | { type: 'txn'; friendId: string }
  | { type: 'settleFriend'; friendId: string }
  | { type: 'expense'; groupId: string; receipts?: PendingAttachment[] };

interface QuickAddState {
  flow: QuickAddFlow;
  menuOpen: boolean;
  open: (flow: NonNullable<QuickAddFlow>) => void;
  close: () => void;
  setMenu: (open: boolean) => void;
}

export const useQuickAdd = create<QuickAddState>((set) => ({
  flow: null,
  menuOpen: false,
  open: (flow) => set({ flow, menuOpen: false }),
  close: () => set({ flow: null }),
  setMenu: (menuOpen) => set({ menuOpen }),
}));
