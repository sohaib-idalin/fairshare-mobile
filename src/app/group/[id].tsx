import { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { HandCoins, Pin, PinOff, Receipt } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { TopBar } from "@/ui/TopBar";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { AvatarStack } from "@/ui/Avatar";
import { Button, IconButton } from "@/ui/Button";
import { BalanceLines, balanceSentence } from "@/ui/Money";
import { Badge } from "@/ui/Controls";
import { Pressable } from "@/ui/Pressable";
import { useToast } from "@/ui/Toast";
import { cn } from "@/ui/cn";
import { useAppData, useLiveRead } from "@/data/useData";
import { db } from "@/data/db";
import { groupExpenses, groupMembers, yourGroupNet } from "@/data/select";
import {
  addExpense,
  deleteExpense,
  restoreExpense,
  updateGroup,
} from "@/data/repos";
import { todayISO } from "@/lib/dates";
import { useSettings } from "@/features/settings/store";
import { ExpenseForm } from "@/features/groups/ExpenseForm";
import { ExpenseDetail } from "@/features/groups/ExpenseDetail";
import {
  GroupSettleForm,
  type SettleSeed,
} from "@/features/groups/GroupSettleForm";
import { GroupForm } from "@/features/groups/GroupForm";
import { ExpensesTab } from "@/features/groups/tabs/ExpensesTab";
import { BalancesTab } from "@/features/groups/tabs/BalancesTab";
import { StatsTab } from "@/features/groups/tabs/StatsTab";
import { ActivityTab } from "@/features/groups/tabs/ActivityTab";
import { SettingsTab } from "@/features/groups/tabs/SettingsTab";
import type { Expense } from "@/domain/types";

type Tab = "expenses" | "balances" | "stats" | "activity" | "settings";
const TABS: { value: Tab; label: string }[] = [
  { value: "expenses", label: "Expenses" },
  { value: "balances", label: "Balances" },
  { value: "stats", label: "Stats" },
  { value: "activity", label: "Activity" },
  { value: "settings", label: "Settings" },
];

type Open =
  | null
  | { kind: "expense"; editing?: Expense }
  | { kind: "detail"; id: string }
  | { kind: "settle"; seed?: SettleSeed }
  | { kind: "edit" };

export default function GroupDetail() {
  const { id = "", expense: expenseParam } = useLocalSearchParams<{
    id: string;
    expense?: string;
  }>();
  const data = useAppData();
  const toast = useToast();
  const haptics = useSettings((s) => s.haptics);
  const [tab, setTab] = useState<Tab>("expenses");
  const [open, setOpen] = useState<Open>(
    expenseParam ? { kind: "detail", id: expenseParam } : null,
  );

  // A link to one expense (from search or activity) opens it, also when this page is already open.
  const [seenParam, setSeenParam] = useState(expenseParam);
  if (expenseParam !== seenParam) {
    setSeenParam(expenseParam);
    if (expenseParam) setOpen({ kind: "detail", id: expenseParam });
  }

  const group = data.groups.find((g) => g.id === id && !g.deletedAt);
  const { members, expenses, net } = useMemo(
    () =>
      group
        ? {
            members: groupMembers(data, group.id),
            expenses: groupExpenses(data, group.id),
            net: yourGroupNet(data, group.id),
          }
        : { members: [], expenses: [], net: {} },
    [data, group],
  );
  const withReceipts = useLiveRead(
    () =>
      new Set(
        db.attachments
          .where("ownerType")
          .equals("expense")
          .allSync()
          .map((a) => a.ownerId),
      ),
    ["attachments"],
    "expense",
  );

  if (!group) {
    return (
      <View className="flex-1 bg-bg">
        <TopBar back title="Not found" />
        <Text tone="muted" className="px-5 pt-4">
          This group no longer exists.
        </Text>
      </View>
    );
  }

  const you = members.find((m) => m.kind === "you");
  const detail =
    open?.kind === "detail"
      ? expenses.find((e) => e.id === open.id)
      : undefined;
  const others = members
    .filter((m) => m.kind !== "you")
    .map((m) => m.displayName);

  const removeExpense = async (e: Expense) => {
    await deleteExpense(e.id);
    toast("Expense deleted", { undo: () => void restoreExpense(e.id) });
  };

  const settleAll = async (plan: SettleSeed[]) => {
    for (const p of plan) {
      await addExpense({
        groupId: group.id,
        type: "transfer",
        title: "Settlement",
        occurredOn: todayISO(),
        currency: p.currency,
        amountMinor: p.amountMinor,
        splitMethod: "exact",
        payers: [{ memberId: p.from, amountMinor: p.amountMinor }],
        splits: [{ memberId: p.to, shareMinor: p.amountMinor }],
      });
    }
    if (haptics)
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => {},
      );
    toast(`Recorded ${plan.length} payments. Everyone is settled up.`);
  };

  const closeDetail = () => {
    setOpen(null);
    if (expenseParam) router.setParams({ expense: undefined });
  };

  return (
    <View className="flex-1 bg-bg">
      <TopBar
        back
        title={`${group.emoji ? `${group.emoji} ` : ""}${group.name}`}
        actions={
          <IconButton
            icon={group.pinned ? PinOff : Pin}
            label={group.pinned ? "Unpin group" : "Pin group"}
            onPress={() =>
              void updateGroup(group.id, { pinned: !group.pinned })
            }
            testID="group-pin"
          />
        }
      />
      <Screen bottomSpace={32} stickyHeaderIndices={[1]} testID="group-screen">
        <View
          className="mb-4 gap-4 rounded-xl border border-primary/15 bg-primary-soft/25 p-5"
          accessibilityLabel={balanceSentence(net, "The group")}
        >
          <View className="flex-row items-center justify-between gap-3">
            <View className="min-w-0 flex-1 gap-1.5">
              <Text variant="label" tone="muted">
                {Object.values(net).some((v) => v > 0)
                  ? "You get back"
                  : Object.values(net).some((v) => v < 0)
                    ? "You owe"
                    : "Your balance"}
              </Text>
              <BalanceLines
                map={net}
                emptyLabel="You're settled up"
                variant="headline"
                align="left"
              />
            </View>
            <View className="items-end gap-1.5">
              <AvatarStack names={others} size={28} max={4} />
              <Text variant="caption" tone="muted">
                {members.length} {members.length === 1 ? "person" : "people"}
              </Text>
              {group.archived ? <Badge label="Archived" tone="muted" /> : null}
            </View>
          </View>
          <View className="flex-row gap-2">
            <Button
              label="Add expense"
              icon={Receipt}
              className="flex-1"
              onPress={() => setOpen({ kind: "expense" })}
              testID="group-add-expense"
            />
            <Button
              label="Settle"
              icon={HandCoins}
              variant="secondary"
              className="flex-1"
              disabled={members.length < 2}
              onPress={() => setTab("balances")}
              testID="group-settle"
            />
          </View>
        </View>

        {/* The tabs stay at the top while a long tab scrolls. */}
        <View className="-mx-4 mb-2 bg-bg py-2">
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-1 px-4"
            accessibilityRole="tablist"
          >
            {TABS.map((t) => {
              const on = t.value === tab;
              return (
                <Pressable
                  key={t.value}
                  onPress={() => setTab(t.value)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  testID={`group-tab-${t.value}`}
                  className={cn(
                    "min-h-[40px] justify-center rounded-full px-4",
                    on ? "bg-fg" : "bg-transparent",
                  )}
                >
                  <Text
                    variant="label"
                    weight={on ? "semibold" : "medium"}
                    className={on ? "text-bg" : "text-muted-fg"}
                  >
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {tab === "expenses" ? (
          <ExpensesTab
            expenses={expenses}
            members={members}
            youId={you?.id ?? ""}
            withReceipts={withReceipts}
            onOpen={(e) => setOpen({ kind: "detail", id: e.id })}
            onEdit={(e) => setOpen({ kind: "expense", editing: e })}
            onDelete={(e) => void removeExpense(e)}
            onAdd={() => setOpen({ kind: "expense" })}
          />
        ) : tab === "balances" ? (
          <BalancesTab
            expenses={expenses}
            members={members}
            onRecord={(seed) => setOpen({ kind: "settle", seed })}
            onSettleAll={(plan) => void settleAll(plan)}
            onManual={() => setOpen({ kind: "settle" })}
          />
        ) : tab === "stats" ? (
          <StatsTab group={group} members={members} expenses={expenses} />
        ) : tab === "activity" ? (
          <ActivityTab groupId={group.id} />
        ) : (
          <SettingsTab
            group={group}
            members={members}
            expenses={expenses}
            onEdit={() => setOpen({ kind: "edit" })}
          />
        )}
      </Screen>

      {open?.kind === "expense" ? (
        <ExpenseForm
          group={group}
          members={members}
          editing={open.editing}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {open?.kind === "detail" && detail ? (
        <ExpenseDetail
          key={detail.id}
          expense={detail}
          members={members}
          onEdit={() => setOpen({ kind: "expense", editing: detail })}
          onClose={closeDetail}
        />
      ) : null}
      {open?.kind === "settle" ? (
        <GroupSettleForm
          group={group}
          members={members}
          initial={open.seed}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {open?.kind === "edit" ? (
        <GroupForm editing={group} onClose={() => setOpen(null)} />
      ) : null}
    </View>
  );
}
