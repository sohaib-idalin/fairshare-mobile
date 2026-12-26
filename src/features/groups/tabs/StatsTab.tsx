import { View } from "react-native";
import { BarChart3, FileText } from "lucide-react-native";
import { Button } from "@/ui/Button";
import { groupStatementHtml } from "@/lib/statement";
import { previewStatement } from "@/lib/statementPreview";
import { Text } from "@/ui/Text";
import { Money } from "@/ui/Money";
import { Donut, Bars } from "@/ui/Charts";
import { EmptyState, SectionHeader } from "@/ui/Controls";
import { Avatar } from "@/ui/Avatar";
import { Sparkline } from "@/ui/Sparkline";
import { memberNetHistory } from "@/domain/history";
import { useTheme } from "@/ui/theme/ThemeProvider";
import { getCategory } from "@/domain/categories";
import { formatMinor } from "@/domain/money";
import { dayLabel } from "@/lib/dates";
import { format, parseISO } from "date-fns";
import type { Expense, Group, GroupMember } from "@/domain/types";
import { ExpenseFilters } from "../ExpenseFilters";
import { anyFilter, applyExpenseFilters, type ExpenseFilterState } from "../filters";

/** The filter bar over the group's stats; the same filters as the expense list. */
export function StatsTab({
  group,
  members,
  expenses,
  withReceipts,
  filters,
  onFilters,
}: {
  group: Group;
  members: GroupMember[];
  expenses: Expense[];
  withReceipts: Set<string>;
  filters: ExpenseFilterState;
  onFilters: (f: ExpenseFilterState) => void;
}) {
  const nameOf = (id: string) => members.find((m) => m.id === id)?.displayName;
  const scoped = applyExpenseFilters(expenses, filters, withReceipts, nameOf);
  const categoriesInUse = [...new Set(expenses.map((e) => e.category).filter((c): c is string => !!c))];
  return (
    <View className="gap-4">
      {expenses.length > 0 ? (
        <ExpenseFilters value={filters} onChange={onFilters} members={members} categoriesInUse={categoriesInUse} />
      ) : null}
      <StatsBody group={group} members={members} expenses={scoped} filtered={anyFilter(filters)} />
      {expenses.length > 0 ? (
        <View onLayout={(e) => console.log("FSBTN", JSON.stringify(e.nativeEvent.layout), Date.now())}>
        <Button
          variant="secondary"
          icon={FileText}
          label="Statement (PDF)"
          block
          testID="group-statement"
          onPress={() => { console.log("FSPRESS", Date.now()); previewStatement(groupStatementHtml(group, members, expenses), `${group.name} statement`); }}
        />
        </View>
      ) : null}
    </View>
  );
}

/** What the group spent, on what, by whom, in the group's own currency. */
function StatsBody({
  group,
  members,
  expenses,
  filtered,
}: {
  group: Group;
  members: GroupMember[];
  expenses: Expense[];
  filtered: boolean;
}) {
  const { c } = useTheme();
  const cur = group.currency;
  const spend = expenses.filter(
    (e) => e.type === "expense" && e.currency === cur,
  );
  const other = expenses.filter(
    (e) => e.type === "expense" && e.currency !== cur,
  ).length;

  if (spend.length === 0) {
    return (
      <EmptyState
        icon={BarChart3}
        title={filtered ? "No matching expenses" : "Nothing to chart yet"}
        body={filtered ? "Nothing matches those filters." : `Stats count expenses in ${cur}. Add one and it shows here.`}
      />
    );
  }

  const total = spend.reduce((s, e) => s + e.amountMinor, 0);
  const cats = new Map<string, number>();
  for (const e of spend)
    cats.set(
      e.category ?? "other",
      (cats.get(e.category ?? "other") ?? 0) + e.amountMinor,
    );
  const sortedCats = [...cats.entries()].sort((a, b) => b[1] - a[1]);
  const palette = [
    c("primary"),
    c("credit"),
    c("warn"),
    c("debt"),
    c("muted-fg"),
  ];
  const top = sortedCats
    .slice(0, 4)
    .map(([k, v], i) => ({
      label: getCategory(k).label,
      value: v,
      color: palette[i]!,
    }));
  const rest = sortedCats.slice(4).reduce((s, [, v]) => s + v, 0);
  const slices =
    rest > 0
      ? [...top, { label: "Everything else", value: rest, color: palette[4]! }]
      : top;

  const months = new Map<string, number>();
  for (const e of spend)
    months.set(
      e.occurredOn.slice(0, 7),
      (months.get(e.occurredOn.slice(0, 7)) ?? 0) + e.amountMinor,
    );
  const monthBars = [...months.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([k, v]) => ({
      label: format(parseISO(`${k}-01`), "MMM"),
      value: v / 100,
    }));

  const paid = new Map<string, number>();
  const share = new Map<string, number>();
  for (const e of spend) {
    for (const p of e.payers)
      paid.set(p.memberId, (paid.get(p.memberId) ?? 0) + p.amountMinor);
    for (const s of e.splits)
      share.set(s.memberId, (share.get(s.memberId) ?? 0) + s.shareMinor);
  }
  const perMember = members
    .map((m) => ({ m, paid: paid.get(m.id) ?? 0, share: share.get(m.id) ?? 0 }))
    .filter((r) => r.paid > 0 || r.share > 0)
    .sort((a, b) => b.paid - a.paid);
  const max = Math.max(1, ...perMember.map((r) => Math.max(r.paid, r.share)));
  const history = memberNetHistory(
    expenses,
    members.map((m) => m.id),
    cur,
  );
  const next =
    perMember.length > 1
      ? [...perMember].sort((a, b) => a.paid - a.share - (b.paid - b.share))[0]
      : undefined;

  const biggest = spend.reduce((a, b) =>
    b.amountMinor > a.amountMinor ? b : a,
  );
  const dates = spend.map((e) => e.occurredOn).sort();
  const days = Math.max(
    1,
    Math.round(
      (Date.parse(dates[dates.length - 1]!) - Date.parse(dates[0]!)) / 86400000,
    ) + 1,
  );
  const fmt = (m: number) =>
    formatMinor(m, cur, undefined, { signDisplay: "never" });

  return (
    <View className="gap-6">
      <View className="flex-row gap-3">
        <Figure label="Spent" value={fmt(total)} />
        <Figure label="Per day" value={fmt(Math.round(total / days))} />
        <Figure
          label="Per person"
          value={fmt(Math.round(total / Math.max(1, members.length)))}
        />
      </View>

      <View className="gap-3">
        <SectionHeader title="By category" />
        <View className="flex-row items-center gap-5 rounded-lg border border-border/60 bg-surface p-4">
          <Donut slices={slices} size={132} stroke={18} />
          <View className="flex-1 gap-2">
            {slices.map((s) => (
              <View key={s.label} className="flex-row items-center gap-2">
                <View
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 5,
                    backgroundColor: s.color,
                  }}
                />
                <Text variant="label" numberOfLines={1} className="flex-1">
                  {s.label}
                </Text>
                <Text variant="label" tone="muted" tabular>
                  {Math.round((s.value / total) * 100)}%
                </Text>
              </View>
            ))}
          </View>
        </View>
      </View>

      {monthBars.length > 1 ? (
        <View className="gap-3">
          <SectionHeader title="By month" />
          <View className="rounded-lg border border-border/60 bg-surface p-4">
            <Bars data={monthBars} height={120} />
          </View>
        </View>
      ) : null}

      <View className="gap-3">
        <SectionHeader title="Paid and fair share" />
        <View className="gap-4 rounded-lg border border-border/60 bg-surface p-4">
          {perMember.map((r) => (
            <View key={r.m.id} className="gap-1.5">
              <View className="flex-row items-center gap-2">
                <Avatar name={r.m.displayName} size={24} />
                <Text weight="medium" numberOfLines={1} className="flex-1">
                  {r.m.kind === "you" ? "You" : r.m.displayName}
                </Text>
                <Money
                  minor={r.paid}
                  currency={cur}
                  variant="label"
                  weight="semibold"
                />
              </View>
              <View className="h-2 overflow-hidden rounded-full bg-muted">
                <View
                  className="h-2 rounded-full bg-primary"
                  style={{ width: `${(r.paid / max) * 100}%` }}
                />
              </View>
              <View className="h-1.5 overflow-hidden rounded-full bg-muted">
                <View
                  className="h-1.5 rounded-full bg-muted-fg/60"
                  style={{ width: `${(r.share / max) * 100}%` }}
                />
              </View>
              <View className="flex-row items-center justify-between gap-3">
                <Text variant="caption" tone="muted" className="shrink">
                  Fair share {fmt(r.share)}
                </Text>
                <Sparkline
                  points={history.get(r.m.id) ?? []}
                  label={`${r.m.kind === "you" ? "Your" : `${r.m.displayName}'s`} balance over time`}
                  testID={`stats-spark-${r.m.displayName}`}
                />
              </View>
            </View>
          ))}
        </View>
        {next && next.paid - next.share < 0 ? (
          <Text variant="label" tone="muted" className="px-1">
            {next.m.kind === "you" ? "You have" : `${next.m.displayName} has`}{" "}
            paid the least against their share, so they could pick up the next
            bill.
          </Text>
        ) : null}
      </View>

      <View className="gap-1 rounded-lg bg-muted/60 px-4 py-3">
        <Text variant="label" tone="muted">
          Biggest: {biggest.title || getCategory(biggest.category).label},{" "}
          {fmt(biggest.amountMinor)} {whenSpent(biggest.occurredOn)}
        </Text>
        {other > 0 ? (
          <Text variant="caption" tone="muted">
            {other} {other === 1 ? "expense" : "expenses"} in other currencies{" "}
            {other === 1 ? "is" : "are"} left out.
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-1 gap-0.5 rounded-lg border border-border/60 bg-surface px-3 py-3">
      <Text variant="caption" tone="muted">
        {label}
      </Text>
      <Text
        variant="title"
        weight="bold"
        tabular
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
    </View>
  );
}

/** "today", "yesterday" or "on Wed, 9 Dec", to follow an amount in a sentence. */
function whenSpent(iso: string): string {
  const day = dayLabel(iso);
  return day === "Today" || day === "Yesterday" ? day.toLowerCase() : `on ${day}`;
}
