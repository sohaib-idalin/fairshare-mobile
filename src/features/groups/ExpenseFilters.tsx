import { useRef } from "react";
import { ScrollView, View } from "react-native";
import type { BottomSheetModal } from "@gorhom/bottom-sheet";
import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { format, parseISO } from "date-fns";
import { CalendarDays, Paperclip, SlidersHorizontal, X } from "lucide-react-native";
import { Sheet } from "@/ui/Sheet";
import { SearchField } from "@/ui/SearchField";
import { Chip, Switch } from "@/ui/Controls";
import { Button } from "@/ui/Button";
import { Text } from "@/ui/Text";
import { Icon } from "@/ui/Icon";
import { Pressable } from "@/ui/Pressable";
import { categoryIcon } from "@/ui/categoryIcons";
import { cn } from "@/ui/cn";
import { getCategory } from "@/domain/categories";
import { humaneDate, startOfMonthISO, startOfWeekISO, todayISO } from "@/lib/dates";
import { useSettings } from "@/features/settings/store";
import type { GroupMember } from "@/domain/types";
import { EMPTY_FILTERS, panelFilterCount, type ExpenseFilterState } from "./filters";

type DatePreset = "any" | "week" | "month" | "custom";

function presetOf(f: ExpenseFilterState, weekStart: 0 | 1 | 6): DatePreset {
  if (!f.from && !f.to) return "any";
  const now = new Date();
  if (!f.to && f.from === startOfWeekISO(now, weekStart)) return "week";
  if (!f.to && f.from === startOfMonthISO(now)) return "month";
  return "custom";
}

/**
 * The search pill with a Filters button beside it. Filters open in a sheet:
 * person, category, dates and "has receipt". The filters that are on show as
 * chips under the search, each with an x to take it off.
 */
export function ExpenseFilters({
  value,
  onChange,
  members,
  categoriesInUse,
  showSearch = true,
}: {
  value: ExpenseFilterState;
  onChange: (f: ExpenseFilterState) => void;
  members: GroupMember[];
  categoriesInUse: string[];
  showSearch?: boolean;
}) {
  const sheet = useRef<BottomSheetModal>(null);
  const weekStart = useSettings((s) => s.weekStart);
  const set = (patch: Partial<ExpenseFilterState>) => onChange({ ...value, ...patch });
  const count = panelFilterCount(value);
  const preset = presetOf(value, weekStart);
  const member = members.find((m) => m.id === value.memberId);

  const dateLabel =
    preset === "week"
      ? "This week"
      : preset === "month"
        ? "This month"
        : value.from && value.to
          ? `${humaneDate(value.from)} to ${humaneDate(value.to)}`
          : value.from
            ? `From ${humaneDate(value.from)}`
            : value.to
              ? `Until ${humaneDate(value.to)}`
              : "";

  const pickDay = (which: "from" | "to") =>
    DateTimePickerAndroid.open({
      value: parseISO(value[which] || todayISO()),
      mode: "date",
      maximumDate: new Date(2100, 0, 1),
      onChange: (e, d) => {
        if (e.type === "set" && d) set({ [which]: format(d, "yyyy-MM-dd") });
      },
    });

  const active: { key: string; label: string; clear: () => void }[] = [];
  if (member) active.push({ key: "member", label: member.displayName, clear: () => set({ memberId: "" }) });
  if (value.category) active.push({ key: "category", label: getCategory(value.category).label, clear: () => set({ category: "" }) });
  if (dateLabel) active.push({ key: "date", label: dateLabel, clear: () => set({ from: "", to: "" }) });
  if (value.withReceipt) active.push({ key: "receipt", label: "Has receipt", clear: () => set({ withReceipt: false }) });

  return (
    <View className="gap-2">
      <View className="flex-row items-center gap-2">
        {showSearch ? (
          <View className="flex-1">
            <SearchField
              value={value.query}
              onChange={(query) => set({ query })}
              placeholder="Search this group"
              testID="group-expense-query"
            />
          </View>
        ) : (
          <View className="flex-1" />
        )}
        <Pressable
          onPress={() => sheet.current?.present()}
          accessibilityRole="button"
          accessibilityLabel={count ? `Filters, ${count} on` : "Filters"}
          testID="group-filters"
          className={cn(
            "h-12 flex-row items-center gap-1.5 rounded-full px-4",
            count ? "bg-primary-soft" : "bg-muted",
          )}
        >
          <Icon icon={SlidersHorizontal} size={18} tone={count ? "primary" : "muted-fg"} />
          <Text variant="label" weight="semibold" tone={count ? "primary" : "fg"}>
            {count ? `Filters ${count}` : "Filters"}
          </Text>
        </Pressable>
      </View>

      {active.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {active.map((a) => (
            <Pressable
              key={a.key}
              onPress={a.clear}
              accessibilityRole="button"
              accessibilityLabel={`Remove filter ${a.label}`}
              testID={`filter-chip-${a.key}`}
              className="h-8 flex-row items-center gap-1 rounded-full border border-primary bg-primary-soft pl-3 pr-2"
            >
              <Text variant="label" weight="semibold" tone="primary">
                {a.label}
              </Text>
              <Icon icon={X} size={14} tone="primary" />
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      <Sheet ref={sheet} title="Filters">
        <View className="gap-5">
          {members.length > 1 ? (
            <View>
              <Text variant="label" tone="muted" className="mb-2">
                Person
              </Text>
              <View className="flex-row flex-wrap gap-2">
                <Chip label="Anyone" selected={!value.memberId} onPress={() => set({ memberId: "" })} />
                {members.map((m) => (
                  <Chip
                    key={m.id}
                    label={m.displayName}
                    selected={value.memberId === m.id}
                    onPress={() => set({ memberId: value.memberId === m.id ? "" : m.id })}
                  />
                ))}
              </View>
            </View>
          ) : null}

          {categoriesInUse.length > 1 ? (
            <View>
              <Text variant="label" tone="muted" className="mb-2">
                Category
              </Text>
              <View className="flex-row flex-wrap gap-2">
                <Chip label="Any" selected={!value.category} onPress={() => set({ category: "" })} />
                {categoriesInUse.map((k) => (
                  <Chip
                    key={k}
                    icon={categoryIcon(k)}
                    label={getCategory(k).label}
                    selected={value.category === k}
                    onPress={() => set({ category: value.category === k ? "" : k })}
                  />
                ))}
              </View>
            </View>
          ) : null}

          <View>
            <Text variant="label" tone="muted" className="mb-2">
              Date
            </Text>
            <View className="flex-row flex-wrap gap-2">
              <Chip label="Any date" selected={preset === "any"} onPress={() => set({ from: "", to: "" })} />
              <Chip
                label="This week"
                selected={preset === "week"}
                onPress={() => set({ from: startOfWeekISO(new Date(), weekStart), to: "" })}
              />
              <Chip label="This month" selected={preset === "month"} onPress={() => set({ from: startOfMonthISO(new Date()), to: "" })} />
            </View>
            <View className="mt-3 flex-row gap-2">
              {(["from", "to"] as const).map((w) => (
                <Pressable
                  key={w}
                  onPress={() => pickDay(w)}
                  accessibilityRole="button"
                  accessibilityLabel={`${w === "from" ? "From" : "To"} date, ${value[w] ? humaneDate(value[w]) : "not set"}`}
                  testID={`filter-${w}`}
                  className={cn(
                    "h-12 flex-1 flex-row items-center gap-2 rounded-md border px-3",
                    value[w] && preset === "custom" ? "border-primary bg-primary-soft" : "border-border bg-surface",
                  )}
                >
                  <Icon icon={CalendarDays} size={16} tone="muted-fg" />
                  <View className="min-w-0 flex-1">
                    <Text variant="caption" tone="muted">
                      {w === "from" ? "From" : "To"}
                    </Text>
                    <Text variant="label" weight="semibold" numberOfLines={1}>
                      {value[w] ? humaneDate(value[w]) : "Any day"}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>

          <Pressable
            onPress={() => set({ withReceipt: !value.withReceipt })}
            accessibilityRole="switch"
            accessibilityState={{ checked: value.withReceipt }}
            testID="filter-receipt"
            className="min-h-12 flex-row items-center gap-3"
          >
            <Icon icon={Paperclip} size={18} tone="muted-fg" />
            <Text weight="medium" className="flex-1">
              Has receipt
            </Text>
            <Switch value={value.withReceipt} onChange={(withReceipt) => set({ withReceipt })} label="Has receipt" />
          </Pressable>

          <View className="flex-row gap-3 pt-1">
            <Button
              variant="ghost"
              label="Clear filters"
              className="flex-1"
              disabled={count === 0}
              onPress={() => onChange({ ...EMPTY_FILTERS, query: value.query })}
              testID="filters-clear"
            />
            <Button label="Done" className="flex-1" onPress={() => sheet.current?.dismiss()} testID="filters-done" />
          </View>
        </View>
      </Sheet>
    </View>
  );
}
