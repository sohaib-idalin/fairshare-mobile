import { useState } from "react";
import { View } from "react-native";
import {
  ArrowRight,
  Check,
  Paperclip,
  Pencil,
  Receipt,
  Trash2,
} from "lucide-react-native";
import { Text } from "@/ui/Text";
import { Button } from "@/ui/Button";
import { EmptyState, Badge } from "@/ui/Controls";
import { AvatarStack } from "@/ui/Avatar";
import { Money } from "@/ui/Money";
import { Icon } from "@/ui/Icon";
import { SwipeRow } from "@/ui/SwipeRow";
import { Pressable } from "@/ui/Pressable";
import { categoryIcon } from "@/ui/categoryIcons";
import { cn } from "@/ui/cn";
import { getCategory } from "@/domain/categories";
import { dayLabel } from "@/lib/dates";
import type { Expense, GroupMember } from "@/domain/types";
import { ExpenseFilters } from "../ExpenseFilters";
import { useSettings } from "@/features/settings/store";
import {
  applyExpenseFilters,
  EMPTY_FILTERS,
  type ExpenseFilterState,
} from "../filters";
import { useProgressive } from "@/ui/useProgressive";

/**
 * The group's expenses by day, newest first. Tap to open, swipe right to edit, left to delete.
 * Long press, or Select, picks several at once.
 */
export function ExpensesTab({
  expenses,
  members,
  youId,
  withReceipts,
  filters,
  onFilters,
  onOpen,
  onEdit,
  onDelete,
  onAdd,
  selected,
  onSelect,
}: {
  expenses: Expense[];
  members: GroupMember[];
  youId: string;
  withReceipts: Set<string>;
  filters: ExpenseFilterState;
  onFilters: (f: ExpenseFilterState) => void;
  onOpen: (e: Expense) => void;
  onEdit: (e: Expense) => void;
  onDelete: (e: Expense) => void;
  onAdd: () => void;
  /** The picked expense ids, or null when not selecting. */
  selected: Set<string> | null;
  onSelect: (next: Set<string> | null) => void;
}) {
  const compact = useSettings((s) => s.density === "compact");
  const [limit, setLimit] = useState(60);
  const shown = useProgressive(limit);
  const nameOf = (id: string) => members.find((m) => m.id === id)?.displayName;

  if (expenses.length === 0) {
    return (
      <EmptyState
        icon={Receipt}
        title="No expenses yet"
        body="Add the first one: who paid and how to split it."
      >
        <Button
          label="Add expense"
          icon={Receipt}
          onPress={onAdd}
          testID="group-empty-add"
        />
      </EmptyState>
    );
  }

  const filtered = applyExpenseFilters(expenses, filters, withReceipts, nameOf);
  const categoriesInUse = [
    ...new Set(expenses.map((e) => e.category).filter((c): c is string => !!c)),
  ];

  const toggle = (id: string) => {
    const next = new Set(selected ?? []);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onSelect(next);
  };

  const days: { day: string; items: Expense[] }[] = [];
  for (const e of filtered.slice(0, shown)) {
    const d = dayLabel(e.occurredOn);
    const last = days[days.length - 1];
    if (last && last.day === d) last.items.push(e);
    else days.push({ day: d, items: [e] });
  }

  return (
    <View className="gap-4">
      {expenses.length > 0 ? (
        <ExpenseFilters
          value={filters}
          onChange={onFilters}
          members={members}
          categoriesInUse={categoriesInUse}
        />
      ) : null}
      {filtered.length > 0 ? (
        <View className="-mb-2 min-h-10 flex-row items-center justify-between px-1">
          <Text variant="label" tone="muted" weight="normal">
            {filtered.length} {filtered.length === 1 ? "expense" : "expenses"}
          </Text>
          <Pressable
            onPress={() => onSelect(selected ? null : new Set())}
            hitSlop={10}
            accessibilityRole="button"
            testID="group-select"
          >
            <Text variant="label" weight="semibold" tone="primary">
              {selected ? "Done" : "Select"}
            </Text>
          </Pressable>
        </View>
      ) : null}
      {filtered.length === 0 ? (
        <View className="items-center gap-3 py-8">
          <Text weight="semibold">No matching expenses</Text>
          <Text tone="muted" className="text-center">
            Nothing in this group matches those filters.
          </Text>
          <Button
            variant="secondary"
            size="sm"
            label="Clear filters"
            className="self-center"
            onPress={() => onFilters(EMPTY_FILTERS)}
            testID="filters-clear-empty"
          />
        </View>
      ) : null}
      {days.map((g) => (
        <View key={g.day}>
          <Text
            variant="label"
            weight="semibold"
            tone="muted"
            className="mb-0.5 px-1"
          >
            {g.day}
          </Text>
          <View className="border-t border-border/70">
            {g.items.map((e) => {
              const paid =
                e.payers.find((p) => p.memberId === youId)?.amountMinor ?? 0;
              const share =
                e.splits.find((s) => s.memberId === youId)?.shareMinor ?? 0;
              const yourNet = paid - share;
              const transfer = e.type === "transfer";
              const income = e.type === "income";
              const label = e.title || getCategory(e.category).label;
              const picked = !!selected?.has(e.id);
              const payerNames = e.payers
                .map((p) => nameOf(p.memberId))
                .filter((n): n is string => !!n);
              const partNames = e.splits
                .map((s) => nameOf(s.memberId))
                .filter((n): n is string => !!n);
              const sub = transfer
                ? `${payerNames.join(", ")} paid ${partNames.join(", ")}`
                : yourNet === 0
                  ? "Not involved"
                  : yourNet > 0
                    ? "You lent"
                    : "Your share";
              return (
                <SwipeRow
                  key={e.id}
                  {...(selected
                    ? {}
                    : {
                        swipeRight: {
                          icon: Pencil,
                          label: "Edit",
                          tone: "primary" as const,
                          onAction: () => onEdit(e),
                        },
                        swipeLeft: {
                          icon: Trash2,
                          label: "Delete",
                          tone: "debt" as const,
                          onAction: () => onDelete(e),
                        },
                      })}
                >
                  <Pressable
                    onPress={() => (selected ? toggle(e.id) : onOpen(e))}
                    onLongPress={() =>
                      selected ? toggle(e.id) : onSelect(new Set([e.id]))
                    }
                    dim={0.75}
                    accessibilityRole="button"
                    accessibilityState={selected ? { selected: picked } : {}}
                    accessibilityHint={
                      selected
                        ? "Tap to pick or unpick"
                        : "Swipe right to edit, left to delete. Long press to select several"
                    }
                    testID={`expense-${label}`}
                    className={cn(
                      "flex-row items-center gap-3 border-b px-1",
                      compact ? "min-h-[58px] py-2" : "min-h-[70px] py-3",
                      picked
                        ? "border-primary/30 bg-primary-soft"
                        : "border-border/70 bg-bg",
                    )}
                  >
                    {selected ? (
                      <View
                        className={cn(
                          "h-6 w-6 items-center justify-center rounded-full border-2",
                          picked
                            ? "border-primary bg-primary"
                            : "border-border",
                        )}
                      >
                        {picked ? (
                          <Icon
                            icon={Check}
                            size={14}
                            tone="primary-fg"
                            strokeWidth={3}
                          />
                        ) : null}
                      </View>
                    ) : null}
                    <View
                      className={cn(
                        "h-10 w-10 items-center justify-center rounded-[13px]",
                        transfer
                          ? "bg-primary-soft"
                          : income
                            ? "bg-credit-soft"
                            : "bg-surface",
                      )}
                    >
                      <Icon
                        icon={categoryIcon(e.category)}
                        size={18}
                        tone={
                          transfer ? "primary" : income ? "credit" : "muted-fg"
                        }
                      />
                    </View>
                    <View className="min-w-0 flex-1 gap-0.5">
                      <View className="flex-row items-center gap-1.5">
                        <Text
                          variant="title"
                          numberOfLines={1}
                          className="shrink"
                        >
                          {label}
                        </Text>
                        {withReceipts.has(e.id) ? (
                          <Icon icon={Paperclip} size={13} tone="muted-fg" />
                        ) : null}
                        {transfer ? <Badge label="Settle" /> : null}
                        {income ? <Badge label="Refund" tone="credit" /> : null}
                      </View>
                      <View className="flex-row items-center gap-1.5">
                        <AvatarStack names={payerNames} size={18} max={3} />
                        <Icon icon={ArrowRight} size={12} tone="muted-fg" />
                        <AvatarStack names={partNames} size={18} max={4} />
                        <Text
                          variant="caption"
                          tone="muted"
                          numberOfLines={1}
                          className="ml-1 shrink"
                        >
                          {sub}
                        </Text>
                      </View>
                    </View>
                    <View className="max-w-[50%] items-end">
                      <Money
                        minor={e.amountMinor}
                        currency={e.currency}
                        variant="title"
                      />
                      {!transfer && yourNet !== 0 ? (
                        <Money
                          minor={yourNet}
                          currency={e.currency}
                          tone="signed"
                          showPlus
                          variant="caption"
                          weight="semibold"
                        />
                      ) : null}
                    </View>
                  </Pressable>
                </SwipeRow>
              );
            })}
          </View>
        </View>
      ))}
      {filtered.length > limit ? (
        <Button
          label={`Show ${Math.min(60, filtered.length - limit)} more`}
          variant="ghost"
          onPress={() => setLimit((l) => l + 60)}
        />
      ) : null}
    </View>
  );
}
