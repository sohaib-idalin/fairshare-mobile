import { ScrollView, View } from "react-native";
import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { Minus, Plus } from "lucide-react-native";
import { Chip } from "@/ui/Controls";
import { Avatar } from "@/ui/Avatar";
import { Text } from "@/ui/Text";
import { Money } from "@/ui/Money";
import { IconButton } from "@/ui/Button";
import { Pressable } from "@/ui/Pressable";
import { useTheme } from "@/ui/theme/ThemeProvider";
import { formatMinor } from "@/domain/money";
import { getCurrency } from "@/domain/currency";
import type { GroupMember } from "@/domain/types";
import {
  SPLIT_METHODS,
  fillLastPercent,
  type SplitDraft,
  type SplitOutcome,
} from "./splitState";

/** Picks the split method and takes each participant's amount, percent, share or adjustment. */
export function SplitEditor({
  draft,
  onChange,
  participants,
  outcome,
  total,
  currency,
}: {
  draft: SplitDraft;
  onChange: (d: SplitDraft) => void;
  participants: GroupMember[];
  outcome: SplitOutcome;
  total: number;
  currency: string;
}) {
  const meta = getCurrency(currency);
  const ids = participants.map((p) => p.id);
  const set = <K extends "exact" | "percent" | "adjust">(
    key: K,
    id: string,
    v: string,
  ) => onChange({ ...draft, [key]: { ...draft[key], [id]: v } });

  return (
    <View className="gap-3">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-2"
        keyboardShouldPersistTaps="handled"
      >
        {SPLIT_METHODS.map((m) => (
          <Chip
            key={m.value}
            label={m.label}
            selected={draft.method === m.value}
            onPress={() => onChange({ ...draft, method: m.value })}
          />
        ))}
      </ScrollView>
      {draft.method === "percent" ? (
        <Pressable
          onPress={() => onChange(fillLastPercent(draft, ids))}
          accessibilityRole="button"
          hitSlop={8}
          className="self-start"
        >
          <Text variant="label" weight="semibold" tone="primary">
            Fill the last person up to 100%
          </Text>
        </Pressable>
      ) : null}
      <View className="gap-1.5">
        {participants.map((m) => {
          const share = outcome.shares?.[m.id];
          return (
            <View
              key={m.id}
              className="min-h-[56px] flex-row items-center gap-3 rounded-md border border-border/60 bg-surface px-3 py-1.5"
            >
              <Avatar name={m.displayName} size={30} />
              <Text
                className="min-w-0 flex-1"
                weight="medium"
                numberOfLines={1}
              >
                {m.displayName}
              </Text>
              {draft.method === "exact" ? (
                <MiniNumber
                  value={draft.exact[m.id] ?? ""}
                  onChange={(v) => set("exact", m.id, v)}
                  prefix={meta.symbol ?? meta.code}
                  label={`${m.displayName}'s amount`}
                />
              ) : null}
              {draft.method === "percent" ? (
                <MiniNumber
                  value={draft.percent[m.id] ?? ""}
                  onChange={(v) => set("percent", m.id, v)}
                  suffix="%"
                  width={72}
                  label={`${m.displayName}'s percent`}
                />
              ) : null}
              {draft.method === "adjustment" ? (
                <MiniNumber
                  value={draft.adjust[m.id] ?? ""}
                  onChange={(v) => set("adjust", m.id, v)}
                  prefix="±"
                  width={84}
                  label={`${m.displayName}'s adjustment`}
                  signed
                />
              ) : null}
              {draft.method === "shares" ? (
                <Stepper
                  name={m.displayName}
                  value={Math.max(
                    0,
                    Math.floor(draft.weights[m.id] ?? m.defaultWeight ?? 1),
                  )}
                  onChange={(v) =>
                    onChange({
                      ...draft,
                      weights: { ...draft.weights, [m.id]: v },
                    })
                  }
                />
              ) : null}
              <View className="w-[88px] items-end">
                {share != null ? (
                  <Money
                    minor={share}
                    currency={currency}
                    variant="label"
                    weight="semibold"
                  />
                ) : (
                  <Text tone="muted">—</Text>
                )}
              </View>
            </View>
          );
        })}
      </View>
      <Text
        variant="caption"
        tone={outcome.error ? "debt" : "credit"}
        accessibilityLiveRegion="polite"
      >
        {outcome.error ??
          `The shares add up to ${formatMinor(total, currency, undefined, { signDisplay: "never" })}.`}
      </Text>
    </View>
  );
}

function MiniNumber({
  value,
  onChange,
  prefix,
  suffix,
  width = 104,
  label,
  signed,
}: {
  value: string;
  onChange: (v: string) => void;
  prefix?: string;
  suffix?: string;
  width?: number;
  label: string;
  signed?: boolean;
}) {
  const { c } = useTheme();
  return (
    <View
      style={{ width }}
      className="h-11 flex-row items-center gap-1 rounded-sm bg-muted px-2"
    >
      {prefix ? (
        <Text variant="caption" tone="muted">
          {prefix}
        </Text>
      ) : null}
      <BottomSheetTextInput
        value={value}
        onChangeText={(t) =>
          onChange(t.replace(signed ? /[^0-9.,-]/g : /[^0-9.,]/g, ""))
        }
        keyboardType={signed ? "numbers-and-punctuation" : "decimal-pad"}
        placeholder="0"
        placeholderTextColor={c("muted-fg")}
        accessibilityLabel={label}
        className="h-11 flex-1 text-right font-sans text-body text-fg"
        style={{ paddingVertical: 0, fontVariant: ["tabular-nums"] }}
      />
      {suffix ? (
        <Text variant="caption" tone="muted">
          {suffix}
        </Text>
      ) : null}
    </View>
  );
}

function Stepper({
  name,
  value,
  onChange,
}: {
  name: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <View className="flex-row items-center">
      <IconButton
        icon={Minus}
        label={`One share less for ${name}`}
        size={36}
        variant="secondary"
        onPress={() => onChange(Math.max(0, value - 1))}
      />
      <Text weight="semibold" tabular className="w-7 text-center">
        {value}
      </Text>
      <IconButton
        icon={Plus}
        label={`One share more for ${name}`}
        size={36}
        variant="secondary"
        onPress={() => onChange(value + 1)}
      />
    </View>
  );
}
