import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import type { BottomSheetModal } from "@gorhom/bottom-sheet";
import { Check, Plus } from "lucide-react-native";
import { Sheet } from "@/ui/Sheet";
import { TextField } from "@/ui/TextField";
import { SearchField } from "@/ui/SearchField";
import { Button, IconButton } from "@/ui/Button";
import { Avatar } from "@/ui/Avatar";
import { Pressable } from "@/ui/Pressable";
import { Text } from "@/ui/Text";
import { Icon } from "@/ui/Icon";
import { useToast } from "@/ui/Toast";
import { cn } from "@/ui/cn";
import {
  findNameConflict,
  normalizeName,
  friendNameTakenMessage,
} from "@/data/names";
import { useAppData } from "@/data/useData";
import type { Friend } from "@/domain/types";

/**
 * Searchable multi-select of friends plus "add a new friend by name". Edits a
 * draft and hands it back on Done. Opens on mount, stacked over the group form.
 */
export function MemberPicker({
  friends,
  selectedIds,
  newNames,
  onApply,
  onClose,
}: {
  friends: Friend[];
  selectedIds: Set<string>;
  newNames: string[];
  onApply: (ids: Set<string>, names: string[]) => void;
  onClose: () => void;
}) {
  const sheet = useRef<BottomSheetModal>(null);
  const toast = useToast();
  const allFriends = useAppData().friends.filter((f) => !f.deletedAt);
  const [draft, setDraft] = useState<Set<string>>(() => new Set(selectedIds));
  const [drafted, setDrafted] = useState<string[]>(() => [...newNames]);
  const [query, setQuery] = useState("");
  const [newName, setNewName] = useState("");

  useEffect(() => {
    sheet.current?.present();
  }, []);

  const q = query.trim().toLowerCase();
  const filtered = friends.filter((f) => f.name.toLowerCase().includes(q));

  const toggle = (id: string) =>
    setDraft((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // Every outcome says what happened; an existing friend is selected rather than rejected.
  const addNew = () => {
    const n = newName.trim();
    if (!n) return;
    setNewName("");
    if (drafted.some((x) => normalizeName(x) === normalizeName(n)))
      return toast(`You've already added ${n}.`);
    const existing = findNameConflict(allFriends, n);
    if (existing) {
      if (friends.some((f) => f.id === existing.id)) {
        setDraft((s) => new Set(s).add(existing.id));
        return toast(
          `${existing.name} is already a friend, so I selected them.`,
        );
      }
      return toast(
        `${friendNameTakenMessage(n)} They're archived. Unarchive them to add them.`,
      );
    }
    setDrafted((p) => [...p, n]);
  };

  const count = draft.size + drafted.length;

  return (
    <Sheet ref={sheet} title="Add members" onDismiss={onClose}>
      <View className="gap-3">
        <View className="flex-row items-end gap-2">
          <View className="flex-1">
            <TextField
              inSheet
              testID="member-new"
              value={newName}
              onChangeText={setNewName}
              placeholder="Add a new friend by name"
              maxLength={60}
              autoCapitalize="words"
              returnKeyType="done"
              onSubmitEditing={addNew}
            />
          </View>
          <IconButton
            testID="member-new-add"
            icon={Plus}
            label="Add new friend"
            variant="tonal"
            size={48}
            onPress={addNew}
          />
        </View>

        {drafted.length > 0 ? (
          <View className="flex-row flex-wrap gap-2">
            {drafted.map((n, i) => (
              <Pressable
                key={`${n}-${i}`}
                onPress={() =>
                  setDrafted((arr) => arr.filter((_, j) => j !== i))
                }
                accessibilityRole="button"
                accessibilityLabel={`Remove ${n}`}
                className="h-9 flex-row items-center gap-1.5 rounded-full border border-primary bg-primary-soft px-3"
              >
                <Text variant="label" weight="semibold" tone="primary">
                  {n}
                </Text>
                <Text variant="caption" tone="primary">
                  new
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {friends.length > 0 ? (
          <>
            {friends.length > 6 ? (
              <SearchField
                inSheet
                value={query}
                onChange={setQuery}
                placeholder="Search your friends"
              />
            ) : null}
            <View className="gap-1.5">
              {filtered.map((f) => {
                const on = draft.has(f.id);
                return (
                  <Pressable
                    key={f.id}
                    testID={`member-${f.name}`}
                    onPress={() => toggle(f.id)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={f.name}
                    className={cn(
                      "min-h-[52px] flex-row items-center gap-3 rounded-md border px-3",
                      on
                        ? "border-primary bg-primary-soft"
                        : "border-border/60",
                    )}
                  >
                    <Avatar name={f.name} color={f.avatarColor} size={32} />
                    <Text className="flex-1" weight="medium" numberOfLines={1}>
                      {f.name}
                    </Text>
                    {on ? (
                      <Icon
                        icon={Check}
                        size={18}
                        tone="primary"
                        strokeWidth={2.5}
                      />
                    ) : null}
                  </Pressable>
                );
              })}
              {filtered.length === 0 ? (
                <Text tone="muted" className="py-6 text-center">
                  No friends match “{query}”.
                </Text>
              ) : null}
            </View>
          </>
        ) : (
          <Text tone="muted">
            Type a name above to add your first friend to this group.
          </Text>
        )}

        <View className="mt-1 flex-row gap-3">
          <Button
            variant="ghost"
            label="Cancel"
            className="flex-1"
            onPress={() => sheet.current?.dismiss()}
          />
          <Button
            testID="member-done"
            label={count > 0 ? `Done · ${count}` : "Done"}
            className="flex-1"
            onPress={() => {
              onApply(draft, drafted);
              sheet.current?.dismiss();
            }}
          />
        </View>
      </View>
    </Sheet>
  );
}
