import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import {
  Archive,
  ArchiveRestore,
  Minus,
  Pencil,
  Plus,
  Trash2,
  UserMinus,
  UserPlus,
  WifiOff,
} from "lucide-react-native";
import { Text } from "@/ui/Text";
import { Button, IconButton } from "@/ui/Button";
import { Avatar } from "@/ui/Avatar";
import { Badge, SectionHeader } from "@/ui/Controls";
import { Icon } from "@/ui/Icon";
import { ConfirmDialog } from "@/ui/Dialog";
import { useToast } from "@/ui/Toast";
import { cn } from "@/ui/cn";
import { GroupSharingCard } from "@/features/cloud/SharingCard";
import { useAppData } from "@/data/useData";
import {
  activeFriends,
  archiveGroupBlocker,
  deleteGroupBlocker,
} from "@/data/select";
import {
  addMember,
  createFriend,
  deleteGroup,
  removeMember,
  restoreGroup,
  setGroupArchived,
  updateMember,
} from "@/data/repos";
import type { Expense, Group, GroupMember } from "@/domain/types";
import { MemberPicker } from "../MemberPicker";

/** Members and their default shares, plus edit, archive and delete for the group. */
export function SettingsTab({
  group,
  members,
  expenses,
  onEdit,
}: {
  group: Group;
  members: GroupMember[];
  expenses: Expense[];
  onEdit: () => void;
}) {
  const data = useAppData();
  const toast = useToast();
  const [picking, setPicking] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState<GroupMember | null>(null);

  const referenced = new Set<string>();
  for (const e of expenses) {
    for (const p of e.payers) referenced.add(p.memberId);
    for (const s of e.splits) referenced.add(s.memberId);
  }
  const archiveBlocker = group.archived
    ? null
    : archiveGroupBlocker(data, group.id);
  const deleteBlocker = deleteGroupBlocker(data, group.id);
  const linked = new Set(members.map((m) => m.linkedFriendId).filter(Boolean));
  const friends = activeFriends(data).filter((f) => !linked.has(f.id));

  const addPeople = async (ids: Set<string>, names: string[]) => {
    let added = 0;
    for (const f of friends.filter((x) => ids.has(x.id))) {
      await addMember(group.id, {
        displayName: f.name,
        kind: "friend",
        linkedFriendId: f.id,
      });
      added++;
    }
    for (const n of names) {
      const res = await createFriend({
        name: n,
        defaultCurrency: group.currency,
      });
      if (!res.ok) {
        toast(res.reason);
        continue;
      }
      await addMember(group.id, {
        displayName: res.value.name,
        kind: "friend",
        linkedFriendId: res.value.id,
      });
      added++;
    }
    if (added) toast(added === 1 ? "Added 1 member" : `Added ${added} members`);
  };

  const toggleArchive = async () => {
    const res = await setGroupArchived(group.id, !group.archived);
    if (!res.ok) return toast(res.reason);
    toast(group.archived ? "Group restored" : "Group archived");
  };

  const remove = async () => {
    await deleteGroup(group.id);
    setConfirmDelete(false);
    router.back();
    toast(`Deleted ${group.name}`, { undo: () => void restoreGroup(group.id) });
  };

  return (
    <View className="gap-6">
      <GroupSharingCard group={group} members={members} />
      <View className="gap-2">
        <SectionHeader title={`Members · ${members.length}`} />
        <Text variant="caption" tone="muted" className="px-1">
          Default shares are used when you split an expense by shares. Use 0
          to leave someone out by default.
        </Text>
        <View className="overflow-hidden rounded-lg border border-border/60 bg-surface">
          {members.map((m, i) => {
            const w = Math.max(0, Math.floor(m.defaultWeight ?? 1));
            return (
              <View
                key={m.id}
                className={cn(
                  "min-h-[60px] flex-row items-center gap-3 px-4 py-2.5",
                  i > 0 && "border-t border-border/50",
                )}
                testID={`member-row-${m.displayName}`}
              >
                <Avatar name={m.displayName} size={36} />
                <View className="min-w-0 flex-1 flex-row items-center gap-2">
                  <Text variant="title" numberOfLines={1} className="shrink">
                    {m.displayName}
                  </Text>
                  {m.kind === "you" ? <Badge label="You" /> : null}
                </View>
                <View className="flex-row items-center">
                  <IconButton
                    icon={Minus}
                    label={`One share less for ${m.displayName}`}
                    size={34}
                    variant="secondary"
                    onPress={() =>
                      void updateMember(m.id, {
                        // 0 leaves them out of share splits by default, as in the web app.
                        defaultWeight: Math.max(0, w - 1),
                      })
                    }
                  />
                  <Text weight="semibold" tabular className="w-7 text-center">
                    {w}
                  </Text>
                  <IconButton
                    icon={Plus}
                    label={`One share more for ${m.displayName}`}
                    size={34}
                    variant="secondary"
                    onPress={() =>
                      void updateMember(m.id, { defaultWeight: w + 1 })
                    }
                  />
                </View>
                {m.kind !== "you" && !referenced.has(m.id) ? (
                  <IconButton
                    icon={UserMinus}
                    label={`Remove ${m.displayName}`}
                    size={36}
                    tone="debt"
                    onPress={() => setConfirmRemove(m)}
                    testID={`member-remove-${m.displayName}`}
                  />
                ) : null}
              </View>
            );
          })}
        </View>
        <Button
          label="Add members"
          icon={UserPlus}
          variant="tonal"
          onPress={() => setPicking(true)}
          testID="group-add-members"
        />
      </View>

      <View className="gap-2">
        <SectionHeader title="Group" />
        <Button
          label="Edit name, emoji and currency"
          icon={Pencil}
          variant="secondary"
          block
          onPress={onEdit}
          testID="group-edit"
        />
        <Button
          label={group.archived ? "Restore from archive" : "Archive group"}
          icon={group.archived ? ArchiveRestore : Archive}
          variant="secondary"
          block
          disabled={!!archiveBlocker}
          onPress={() => void toggleArchive()}
          testID="group-archive"
        />
        {archiveBlocker ? (
          <Text variant="caption" tone="muted" className="px-1">
            {archiveBlocker}
          </Text>
        ) : null}
        <View className="flex-row items-center gap-2 px-1 pt-1">
          <Icon icon={WifiOff} size={14} tone="muted-fg" />
          <Text variant="caption" tone="muted">
            {group.tier === "local"
              ? "Kept on this phone only."
              : "Shared with the people in it."}
          </Text>
        </View>
      </View>

      <View className="gap-2">
        <Button
          label="Delete group"
          icon={Trash2}
          variant="danger"
          block
          disabled={!!deleteBlocker}
          onPress={() => setConfirmDelete(true)}
          testID="group-delete"
        />
        {deleteBlocker ? (
          <Text variant="caption" tone="muted" className="px-1">
            {deleteBlocker}
          </Text>
        ) : null}
      </View>

      {picking ? (
        <MemberPicker
          friends={friends}
          selectedIds={new Set()}
          newNames={[]}
          onApply={(ids, names) => void addPeople(ids, names)}
          onClose={() => setPicking(false)}
        />
      ) : null}
      <ConfirmDialog
        open={confirmDelete}
        title={`Delete ${group.name}?`}
        body={`Its ${expenses.length} ${expenses.length === 1 ? "expense goes" : "expenses go"} to the trash. You can undo right after.`}
        confirmLabel="Delete"
        danger
        onConfirm={() => void remove()}
        onCancel={() => setConfirmDelete(false)}
      />
      <ConfirmDialog
        open={!!confirmRemove}
        title={`Remove ${confirmRemove?.displayName ?? ""}?`}
        body="They stay in your friends list."
        confirmLabel="Remove"
        danger
        onConfirm={() => {
          if (confirmRemove) void removeMember(confirmRemove.id);
          setConfirmRemove(null);
        }}
        onCancel={() => setConfirmRemove(null)}
      />
    </View>
  );
}
