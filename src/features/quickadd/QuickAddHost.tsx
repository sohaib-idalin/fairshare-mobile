import { useEffect, useMemo, useRef } from 'react';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { PickerSheet } from '@/ui/PickerSheet';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { useAppData } from '@/data/useData';
import { activeFriends, activeGroups } from '@/data/select';
import { useQuickAdd } from './store';
import { FormHost } from './forms';

/**
 * Shows whatever the quick-add flow asks for: "which friend?" or "which
 * group?" pickers first, then the matching form sheet.
 */
export function QuickAddHost() {
  const flow = useQuickAdd((s) => s.flow);
  const open = useQuickAdd((s) => s.open);
  const close = useQuickAdd((s) => s.close);
  const data = useAppData();
  const friendSheet = useRef<BottomSheetModal>(null);
  const groupSheet = useRef<BottomSheetModal>(null);

  const friends = useMemo(
    () =>
      activeFriends(data).map((f) => ({
        value: f.id,
        label: f.name,
        leading: <Avatar name={f.name} color={f.avatarColor} size={36} />,
      })),
    [data],
  );
  const groups = useMemo(
    () =>
      activeGroups(data).map((g) => ({
        value: g.id,
        label: g.name,
        sub: g.currency,
        leading: <Avatar name={g.name} emoji={g.emoji} color={g.color} size={36} />,
      })),
    [data],
  );

  useEffect(() => {
    if (flow?.type === 'pickFriend') friendSheet.current?.present();
    if (flow?.type === 'pickGroup') groupSheet.current?.present();
  }, [flow]);

  return (
    <>
      <PickerSheet
        ref={friendSheet}
        title="Add a transaction with"
        onDismiss={() => useQuickAdd.getState().flow?.type === 'pickFriend' && close()}
        items={friends}
        searchPlaceholder="Search friends"
        onPick={(id) => {
          friendSheet.current?.dismiss();
          open({ type: 'txn', friendId: id });
        }}
        footer={
          <Button
            variant="tonal"
            label={friends.length ? 'New friend' : 'Add your first friend'}
            block
            onPress={() => {
              friendSheet.current?.dismiss();
              open({ type: 'newFriend' });
            }}
          />
        }
      />
      <PickerSheet
        ref={groupSheet}
        title={flow?.type === 'pickGroup' && flow.receipts?.length ? 'Add the shared receipt to' : 'Add an expense to'}
        onDismiss={() => useQuickAdd.getState().flow?.type === 'pickGroup' && close()}
        items={groups}
        searchPlaceholder="Search groups"
        onPick={(id) => {
          const cur = useQuickAdd.getState().flow;
          const receipts = cur?.type === 'pickGroup' ? cur.receipts : undefined;
          groupSheet.current?.dismiss();
          open({ type: 'expense', groupId: id, ...(receipts ? { receipts } : {}) });
        }}
        footer={
          <Button
            variant="tonal"
            label={groups.length ? 'New group' : 'Make your first group'}
            block
            onPress={() => {
              groupSheet.current?.dismiss();
              open({ type: 'newGroup' });
            }}
          />
        }
      />
      <FormHost flow={flow} onClose={close} />
    </>
  );
}
