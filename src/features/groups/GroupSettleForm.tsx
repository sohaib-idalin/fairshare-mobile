import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import type { BottomSheetModal } from "@gorhom/bottom-sheet";
import * as Haptics from "expo-haptics";
import { ArrowDown } from "lucide-react-native";
import { Sheet } from "@/ui/Sheet";
import { Text } from "@/ui/Text";
import { Button } from "@/ui/Button";
import { AmountPad } from "@/ui/AmountPad";
import { DateField } from "@/ui/DateField";
import { Banner } from "@/ui/Banner";
import { Avatar } from "@/ui/Avatar";
import { Pressable } from "@/ui/Pressable";
import { Icon } from "@/ui/Icon";
import { useToast } from "@/ui/Toast";
import { cn } from "@/ui/cn";
import { addExpense } from "@/data/repos";
import { useAppData } from "@/data/useData";
import { formatMinor } from "@/domain/money";
import { humaneDate, todayISO } from "@/lib/dates";
import { useSettings } from "@/features/settings/store";
import type { Group, GroupMember } from "@/domain/types";
import { sfx } from "@/lib/sound";

export interface SettleSeed {
  from: string;
  to: string;
  amountMinor: number;
  currency: string;
}

/** One member pays another back directly. Recorded as a settlement, never as a shared cost. */
export function GroupSettleForm({
  group,
  members,
  initial,
  onClose,
}: {
  group: Group;
  members: GroupMember[];
  initial?: SettleSeed | undefined;
  onClose: () => void;
}) {
  const sheet = useRef<BottomSheetModal>(null);
  const toast = useToast();
  const data = useAppData();
  const haptics = useSettings((s) => s.haptics);
  const youId = members.find((m) => m.kind === "you")?.id ?? members[0]!.id;
  const [from, setFrom] = useState(initial?.from ?? youId);
  const [to, setTo] = useState(
    initial?.to ??
      members.find((m) => m.id !== (initial?.from ?? youId))?.id ??
      youId,
  );
  const currency = initial?.currency ?? group.currency;
  const [minor, setMinor] = useState<number | null>(
    initial?.amountMinor ?? null,
  );
  const [date, setDate] = useState(todayISO());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    sheet.current?.present();
  }, []);

  const valid = minor != null && minor > 0 && from !== to;
  const duplicateOf =
    minor != null && minor > 0
      ? data.expenses.find(
          (x) =>
            !x.deletedAt &&
            x.groupId === group.id &&
            x.type === "transfer" &&
            x.amountMinor === minor &&
            x.currency === currency &&
            x.occurredOn === date,
        )
      : undefined;
  const nameOf = (id: string) =>
    members.find((m) => m.id === id)?.displayName ?? "";

  const save = async () => {
    if (!valid || minor == null || saving) return;
    setSaving(true);
    try {
      await addExpense({
        groupId: group.id,
        type: "transfer",
        title: "Settlement",
        occurredOn: date,
        currency,
        amountMinor: minor,
        splitMethod: "exact",
        payers: [{ memberId: from, amountMinor: minor }],
        splits: [{ memberId: to, shareMinor: minor }],
      });
      if (haptics)
        Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        ).catch(() => {});
      sfx.success();
      toast(`Recorded ${nameOf(from)} paying ${nameOf(to)}`);
      sheet.current?.dismiss();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet ref={sheet} title="Record a settlement" onDismiss={onClose}>
      <View className="gap-4">
        <Text tone="muted">
          One member pays another directly. It isn&apos;t a shared cost.
        </Text>
        {duplicateOf ? (
          <Banner
            message={`A settlement of ${formatMinor(duplicateOf.amountMinor, duplicateOf.currency)} on ${humaneDate(duplicateOf.occurredOn)} is already in this group. You can still record this one.`}
          />
        ) : null}
        <MemberPick
          label="Who paid"
          members={members}
          value={from}
          onChange={setFrom}
          prefix="from"
        />
        <View className="items-center">
          <Icon icon={ArrowDown} size={20} tone="muted-fg" />
        </View>
        <MemberPick
          label="Who got the money"
          members={members}
          value={to}
          onChange={setTo}
          prefix="to"
        />
        {from === to ? (
          <Text variant="caption" tone="debt">
            Pick two different people.
          </Text>
        ) : null}
        <AmountPad
          currency={currency}
          initialMinor={initial?.amountMinor}
          onChange={setMinor}
        />
        <DateField value={date} onChange={setDate} />
        <View className="flex-row gap-3 pt-1">
          <Button
            label="Cancel"
            variant="ghost"
            className="flex-1"
            onPress={() => sheet.current?.dismiss()}
          />
          <Button
            label={duplicateOf ? "Record anyway" : "Record"}
            className="flex-1"
            loading={saving}
            disabled={!valid}
            onPress={() => void save()}
            testID="group-settle-save"
          />
        </View>
      </View>
    </Sheet>
  );
}

function MemberPick({
  label,
  members,
  value,
  onChange,
  prefix,
}: {
  label: string;
  members: GroupMember[];
  value: string;
  onChange: (id: string) => void;
  prefix: string;
}) {
  return (
    <View className="gap-2">
      <Text variant="label" tone="muted">
        {label}
      </Text>
      <View className="flex-row flex-wrap gap-2" accessibilityRole="radiogroup">
        {members.map((m) => (
          <Pressable
            key={m.id}
            onPress={() => onChange(m.id)}
            accessibilityRole="radio"
            accessibilityState={{ selected: value === m.id }}
            accessibilityLabel={m.displayName}
            testID={`settle-${prefix}-${m.displayName}`}
            className={cn(
              "h-10 flex-row items-center gap-1.5 rounded-full border pl-1 pr-3",
              value === m.id
                ? "border-primary bg-primary-soft"
                : "border-border bg-surface",
            )}
          >
            <Avatar name={m.displayName} size={28} />
            <Text
              variant="label"
              weight="semibold"
              tone={value === m.id ? "primary" : "fg"}
            >
              {m.displayName}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
