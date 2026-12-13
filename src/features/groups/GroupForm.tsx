import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import type { BottomSheetModal } from "@gorhom/bottom-sheet";
import { UserPlus, X } from "lucide-react-native";
import { Sheet } from "@/ui/Sheet";
import { TextField } from "@/ui/TextField";
import { Button } from "@/ui/Button";
import { CurrencySelect } from "@/ui/CurrencySelect";
import { Avatar } from "@/ui/Avatar";
import { Pressable } from "@/ui/Pressable";
import { Text } from "@/ui/Text";
import { Icon } from "@/ui/Icon";
import { Badge } from "@/ui/Controls";
import { useToast } from "@/ui/Toast";
import { cn } from "@/ui/cn";
import {
  createFriend,
  createGroup,
  updateGroup,
  groupNameConflict,
  type MemberInput,
} from "@/data/repos";
import { isNameTaken, groupNameTakenMessage } from "@/data/names";
import { useAppData } from "@/data/useData";
import { activeFriends } from "@/data/select";
import { useSettings } from "@/features/settings/store";
import type { Group } from "@/domain/types";
import { MemberPicker } from "./MemberPicker";

export const GROUP_EMOJIS = [
  "🏖️",
  "🏠",
  "🍽️",
  "✈️",
  "🎉",
  "⛰️",
  "🚗",
  "🛒",
  "☕",
  "🎬",
  "💼",
  "🏝️",
];

/** Create or edit a group: emoji, name, currency and, when new, its members. Opens on mount. */
export function GroupForm({
  editing,
  onClose,
  onCreated,
}: {
  editing?: Group | undefined;
  onClose: () => void;
  onCreated?: (id: string) => void;
}) {
  const sheet = useRef<BottomSheetModal>(null);
  const toast = useToast();
  const data = useAppData();
  const defaultCurrency = useSettings((s) => s.defaultCurrency);
  const displayName = useSettings((s) => s.displayName);
  const friends = activeFriends(data);
  const [name, setName] = useState(editing?.name ?? "");
  const [emoji, setEmoji] = useState(editing?.emoji ?? GROUP_EMOJIS[0]!);
  const [currency, setCurrency] = useState(
    editing?.currency ?? defaultCurrency,
  );
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [newFriends, setNewFriends] = useState<string[]>([]);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    sheet.current?.present();
  }, []);

  const trimmed = name.trim();
  const dup = isNameTaken(
    data.groups.filter((g) => !g.deletedAt),
    trimmed,
    editing?.id,
  );
  const valid = trimmed.length > 0 && trimmed.length <= 60 && !dup;
  const error = dup
    ? groupNameTakenMessage(trimmed)
    : touched && !valid
      ? "Enter a name (up to 60 characters)"
      : undefined;
  const selectedFriends = friends.filter((f) => selected.has(f.id));
  const memberCount = selected.size + newFriends.length;

  const save = async () => {
    setTouched(true);
    if (!valid) return;
    setSaving(true);
    try {
      if (editing) {
        const res = await updateGroup(editing.id, {
          name: trimmed,
          emoji,
          currency,
        });
        if (!res.ok) return toast(res.reason);
        toast("Group updated");
        sheet.current?.dismiss();
        return;
      }
      // Check the name before creating any friends, so a clash leaves nothing behind.
      const clash = await groupNameConflict(trimmed);
      if (clash) return toast(clash);
      const members: MemberInput[] = selectedFriends.map((f) => ({
        displayName: f.name,
        kind: "friend",
        linkedFriendId: f.id,
      }));
      for (const n of newFriends) {
        const res = await createFriend({ name: n, defaultCurrency: currency });
        if (!res.ok) return toast(res.reason);
        members.push({
          displayName: res.value.name,
          kind: "friend",
          linkedFriendId: res.value.id,
        });
      }
      const g = await createGroup(
        { name: trimmed, emoji, currency, members },
        displayName || "You",
      );
      if (!g.ok) return toast(g.reason);
      toast(`Created ${g.value.name}`);
      onCreated?.(g.value.id);
      sheet.current?.dismiss();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Sheet
        ref={sheet}
        title={editing ? "Edit group" : "New group"}
        onDismiss={onClose}
      >
        <View className="gap-4">
          <View className="flex-row items-start gap-3">
            <View className="mt-6 h-14 w-14 items-center justify-center rounded-lg bg-primary-soft">
              <Text
                style={{ fontSize: 28, lineHeight: 36 }}
                allowFontScaling={false}
              >
                {emoji}
              </Text>
            </View>
            <View className="flex-1">
              <TextField
                inSheet
                testID="group-name"
                label="Group name"
                // Uncontrolled: Android can jumble fast typing when a
                // controlled value comes back a frame late.
                defaultValue={editing?.name ?? ""}
                onChangeText={setName}
                onBlur={() => setTouched(true)}
                placeholder="e.g. Marrakech trip"
                maxLength={60}
                autoFocus={!editing}
                autoCapitalize="sentences"
                returnKeyType="done"
                error={error}
              />
            </View>
          </View>

          <View
            className="flex-row flex-wrap gap-2"
            accessibilityRole="radiogroup"
            accessibilityLabel="Group icon"
          >
            {GROUP_EMOJIS.map((e) => (
              <Pressable
                key={e}
                onPress={() => setEmoji(e)}
                accessibilityRole="radio"
                accessibilityState={{ selected: emoji === e }}
                accessibilityLabel={e}
                className={cn(
                  "h-11 w-11 items-center justify-center rounded-md",
                  emoji === e
                    ? "border-2 border-primary bg-primary-soft"
                    : "bg-muted",
                )}
              >
                <Text
                  style={{ fontSize: 20, lineHeight: 26 }}
                  allowFontScaling={false}
                >
                  {e}
                </Text>
              </Pressable>
            ))}
          </View>

          <CurrencySelect
            label="Default currency"
            value={currency}
            onChange={setCurrency}
          />

          {!editing ? (
            <View className="gap-2.5">
              <View className="flex-row items-center gap-2">
                <Text weight="semibold">Members</Text>
                <Badge label="You're in" />
                {memberCount > 0 ? (
                  <Text variant="caption" tone="muted">
                    {memberCount + 1} in total
                  </Text>
                ) : null}
              </View>
              <Button
                testID="group-members"
                variant="secondary"
                icon={UserPlus}
                label={
                  memberCount > 0 ? "Add or remove members" : "Add members"
                }
                onPress={() => setPicking(true)}
              />
              {memberCount > 0 ? (
                <View className="flex-row flex-wrap gap-2">
                  {selectedFriends.map((f) => (
                    <Pressable
                      key={f.id}
                      onPress={() =>
                        setSelected((s) => {
                          const n = new Set(s);
                          n.delete(f.id);
                          return n;
                        })
                      }
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${f.name}`}
                      className="h-9 flex-row items-center gap-1.5 rounded-full border border-primary bg-primary-soft pl-1 pr-2.5"
                    >
                      <Avatar name={f.name} color={f.avatarColor} size={26} />
                      <Text variant="label" weight="semibold" tone="primary">
                        {f.name}
                      </Text>
                      <Icon icon={X} size={14} tone="primary" />
                    </Pressable>
                  ))}
                  {newFriends.map((p, i) => (
                    <Pressable
                      key={`new-${i}`}
                      onPress={() =>
                        setNewFriends((arr) => arr.filter((_, j) => j !== i))
                      }
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${p}`}
                      className="h-9 flex-row items-center gap-1.5 rounded-full border border-primary bg-primary-soft px-3"
                    >
                      <Text variant="label" weight="semibold" tone="primary">
                        {p}
                      </Text>
                      <Text variant="caption" tone="primary">
                        new
                      </Text>
                      <Icon icon={X} size={14} tone="primary" />
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}

          <View className="mt-1 flex-row gap-3">
            <Button
              variant="ghost"
              label="Cancel"
              className="flex-1"
              onPress={() => sheet.current?.dismiss()}
            />
            <Button
              testID="group-save"
              label={editing ? "Save" : "Create group"}
              className="flex-1"
              loading={saving}
              disabled={!valid}
              onPress={save}
            />
          </View>
        </View>
      </Sheet>
      {picking ? (
        <MemberPicker
          friends={friends}
          selectedIds={selected}
          newNames={newFriends}
          onApply={(ids, names) => {
            setSelected(ids);
            setNewFriends(names);
          }}
          onClose={() => setPicking(false)}
        />
      ) : null}
    </>
  );
}
