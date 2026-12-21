import { useState } from "react";
import { ScrollView, View } from "react-native";
import {
  ArrowLeftRight,
  Boxes,
  ChevronDown,
  ChevronRight,
  Receipt,
  Search,
  TrendingUp,
  Users,
  type LucideIcon,
} from "lucide-react-native";
import { router, type Href } from "expo-router";
import { TopBar } from "@/ui/TopBar";
import { IconButton } from "@/ui/Button";
import { Screen } from "@/ui/Screen";
import { BalanceCard } from "@/ui/BalanceCard";
import { Text } from "@/ui/Text";
import { Icon } from "@/ui/Icon";
import { Avatar } from "@/ui/Avatar";
import { BalanceLines, Money } from "@/ui/Money";
import { SectionHeader } from "@/ui/Controls";
import { Pressable } from "@/ui/Pressable";
import { categoryIcon } from "@/ui/categoryIcons";
import { cn } from "@/ui/cn";
import { useAppData, type AppData } from "@/data/useData";
import { allPeopleBalances, overallTotals } from "@/data/select";
import { convertMapTo } from "@/domain/rates";
import { getCategory } from "@/domain/categories";
import { humaneDate, relativeTime, todayLong } from "@/lib/dates";
import { useSettings } from "@/features/settings/store";
import { useQuickAdd, type QuickAddFlow } from "@/features/quickadd/store";

function greeting(d = new Date()): string {
  const h = d.getHours();
  return h < 5
    ? "Good night"
    : h < 12
      ? "Good morning"
      : h < 18
        ? "Good afternoon"
        : "Good evening";
}

const ACTIONS: {
  icon: LucideIcon;
  label: string;
  flow: NonNullable<QuickAddFlow>;
}[] = [
  { icon: ArrowLeftRight, label: "Transaction", flow: { type: "pickFriend" } },
  { icon: Receipt, label: "Expense", flow: { type: "pickGroup" } },
  { icon: Users, label: "Friend", flow: { type: "newFriend" } },
  { icon: Boxes, label: "Group", flow: { type: "newGroup" } },
];

export default function Home() {
  const data = useAppData();
  const {
    defaultCurrency,
    rates,
    displayName,
    showInsights,
    showNeedsAttention,
  } = useSettings();
  const quickAdd = useQuickAdd((s) => s.open);
  const totals = overallTotals(data);
  const conv = convertMapTo(totals.net, defaultCurrency, rates);
  const many =
    Object.keys(totals.net).length > 1 ||
    (Object.keys(totals.net)[0] ?? defaultCurrency) !== defaultCurrency;
  const people = allPeopleBalances(data);
  const magnitude = (m: Record<string, number>) =>
    Math.abs(convertMapTo(m, defaultCurrency, rates).total);
  const top = [...people]
    .sort((a, b) => magnitude(b.net) - magnitude(a.net))
    .slice(0, 4);
  const oweMe = people.filter((p) =>
    Object.values(p.net).some((v) => v > 0),
  ).length;
  const iOwe = people.filter((p) =>
    Object.values(p.net).some((v) => v < 0),
  ).length;
  const recent = recentItems(data);

  return (
    <View className="flex-1 bg-bg">
      <TopBar
        large
        title={`${greeting()}, ${displayName || "You"}`}
        subtitle={todayLong()}
        actions={
          <IconButton
            icon={Search}
            label="Search"
            onPress={() => router.push("/search")}
            testID="home-search"
          />
        }
      />
      <Screen>
        <BalanceCard
          net={totals.net}
          owed={totals.owed}
          owe={totals.owe}
          converted={
            many
              ? { minor: conv.total, currency: defaultCurrency, approx: true }
              : undefined
          }
          meter={{
            owed: convertMapTo(totals.owed, defaultCurrency, rates).total,
            owe: convertMapTo(totals.owe, defaultCurrency, rates).total,
          }}
          onPressOwed={() => router.navigate("/friends")}
          onPressOwe={() => router.navigate("/friends")}
        />

        {showNeedsAttention && oweMe + iOwe > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            className="-mx-5 mt-3"
            contentContainerClassName="gap-2 px-5"
          >
            {oweMe > 0 ? (
              <Attention
                tone="credit"
                label={`${oweMe} ${oweMe === 1 ? "person owes" : "people owe"} you`}
              />
            ) : null}
            {iOwe > 0 ? (
              <Attention
                tone="debt"
                label={`You owe ${iOwe} ${iOwe === 1 ? "person" : "people"}`}
              />
            ) : null}
          </ScrollView>
        ) : null}

        <View className="mt-4 flex-row gap-2">
          {ACTIONS.map((a) => (
            <Pressable
              key={a.label}
              onPress={() => quickAdd(a.flow)}
              accessibilityRole="button"
              accessibilityLabel={`Add ${a.label.toLowerCase()}`}
              testID={`home-${a.flow.type}`}
              className="min-h-[76px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-border/60 bg-surface px-1"
            >
              <View className="h-9 w-9 items-center justify-center rounded-full bg-primary-soft">
                <Icon icon={a.icon} size={18} tone="primary" />
              </View>
              {/* With large system text, "Transaction" shrinks to fit rather than being cut. */}
              <Text
                variant="caption"
                weight="medium"
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {a.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {top.length > 0 ? (
          <View className="mt-6 gap-2">
            <SectionHeader
              title="Top balances"
              action="See all"
              onAction={() => router.navigate("/friends")}
            />
            <View className="overflow-hidden rounded-lg border border-border/60 bg-surface">
              {top.map((p, i) => (
                <Pressable
                  key={p.friendId}
                  onPress={() => router.push(`/friend/${p.friendId}`)}
                  accessibilityRole="button"
                  testID={`home-top-${p.name}`}
                  className={cn(
                    "min-h-[60px] flex-row items-center gap-3 px-4 py-3",
                    i > 0 && "border-t border-border/50",
                  )}
                >
                  <Avatar name={p.name} color={p.color} size={36} />
                  <Text variant="title" numberOfLines={1} className="flex-1">
                    {p.name}
                  </Text>
                  <BalanceLines map={p.net} />
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {recent.length > 0 ? (
          <View className="mt-6 gap-2">
            <SectionHeader
              title="Recent"
              action="Activity"
              onAction={() => router.navigate("/activity")}
            />
            <View className="overflow-hidden rounded-lg border border-border/60 bg-surface">
              {recent.map((r, i) => (
                <Pressable
                  key={r.id}
                  onPress={() => router.push(r.to)}
                  accessibilityRole="button"
                  className={cn(
                    "min-h-[60px] flex-row items-center gap-3 px-4 py-3",
                    i > 0 && "border-t border-border/50",
                  )}
                >
                  <View className="h-9 w-9 items-center justify-center rounded-full bg-muted">
                    <Icon icon={r.icon} size={17} tone="muted-fg" />
                  </View>
                  <View className="min-w-0 flex-1">
                    <Text numberOfLines={1} weight="medium">
                      {r.title}
                    </Text>
                    <Text variant="caption" tone="muted" numberOfLines={1}>
                      {r.subtitle} · {relativeTime(r.ts)}
                    </Text>
                  </View>
                  <Money
                    minor={r.amount}
                    currency={r.currency}
                    variant="label"
                    weight="semibold"
                  />
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {showInsights ? (
          <ThisMonth data={data} currency={defaultCurrency} rates={rates} />
        ) : null}
      </Screen>
    </View>
  );
}

function Attention({
  tone,
  label,
}: {
  tone: "credit" | "debt";
  label: string;
}) {
  return (
    <Pressable
      onPress={() => router.navigate("/friends")}
      accessibilityRole="button"
      className={cn(
        "min-h-10 flex-row items-center gap-2 rounded-full px-4",
        tone === "credit" ? "bg-credit/12" : "bg-debt/12",
      )}
    >
      <View
        className={cn(
          "h-2 w-2 rounded-full",
          tone === "credit" ? "bg-credit" : "bg-debt",
        )}
      />
      <Text variant="label" weight="semibold" tone={tone}>
        {label}
      </Text>
      <Icon icon={ChevronRight} size={14} tone={tone} />
    </Pressable>
  );
}

interface Recent {
  id: string;
  title: string;
  subtitle: string;
  ts: number;
  icon: LucideIcon;
  amount: number;
  currency: string;
  to: Href;
}

/** The last few things that moved money, friends and groups together. */
function recentItems(data: AppData): Recent[] {
  const out: Recent[] = [];
  for (const t of data.transactions) {
    if (t.deletedAt) continue;
    const f = data.friends.find((x) => x.id === t.friendId && !x.deletedAt);
    if (!f) continue;
    out.push({
      id: t.id,
      title: f.name,
      subtitle:
        t.type === "give"
          ? "You paid"
          : t.type === "receive"
            ? "You received"
            : "Settlement",
      ts: t.updatedAt,
      icon: ArrowLeftRight,
      amount: t.amountMinor,
      currency: t.currency,
      to: `/friend/${f.id}`,
    });
  }
  for (const e of data.expenses) {
    if (e.deletedAt) continue;
    const g = data.groups.find((x) => x.id === e.groupId && !x.deletedAt);
    if (!g) continue;
    out.push({
      id: e.id,
      title: e.title || getCategory(e.category).label,
      subtitle: `${g.name} · ${humaneDate(e.occurredOn)}`,
      ts: e.updatedAt,
      icon: categoryIcon(e.category),
      amount: e.amountMinor,
      currency: e.currency,
      to: `/group/${g.id}?expense=${e.id}`,
    });
  }
  return out.sort((a, b) => b.ts - a.ts).slice(0, 5);
}

/** This month's spending, folded away so the home screen stays calm. */
function ThisMonth({
  data,
  currency,
  rates,
}: {
  data: AppData;
  currency: string;
  rates: Record<string, string>;
}) {
  const [open, setOpen] = useState(false);
  const month = new Date().toISOString().slice(0, 7);
  const spend: Record<string, number> = {};
  const byCat = new Map<string, number>();
  let count = 0;
  for (const e of data.expenses) {
    if (e.deletedAt || e.type !== "expense" || !e.occurredOn.startsWith(month))
      continue;
    count++;
    spend[e.currency] = (spend[e.currency] ?? 0) + e.amountMinor;
    const inDisplay = convertMapTo(
      { [e.currency]: e.amountMinor },
      currency,
      rates,
    ).total;
    byCat.set(
      e.category ?? "other",
      (byCat.get(e.category ?? "other") ?? 0) + inDisplay,
    );
  }
  const given: Record<string, number> = {};
  const received: Record<string, number> = {};
  for (const t of data.transactions) {
    if (t.deletedAt || !t.occurredOn.startsWith(month)) continue;
    if (t.type === "give")
      given[t.currency] = (given[t.currency] ?? 0) + t.amountMinor;
    else if (t.type === "receive")
      received[t.currency] = (received[t.currency] ?? 0) + t.amountMinor;
  }
  const g = convertMapTo(given, currency, rates).total;
  const r = convertMapTo(received, currency, rates).total;
  if (count === 0 && g === 0 && r === 0) return null;
  const topCat = [...byCat.entries()].sort((a, b) => b[1] - a[1])[0];
  const max = Math.max(1, g, r);

  return (
    <View className="mt-6">
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        className="min-h-12 flex-row items-center gap-2"
        testID="home-month"
      >
        <Icon icon={TrendingUp} size={16} tone="primary" />
        <Text variant="title" className="flex-1">
          This month
        </Text>
        <Icon
          icon={open ? ChevronDown : ChevronRight}
          size={18}
          tone="muted-fg"
        />
      </Pressable>
      {open ? (
        <View className="gap-4 rounded-lg border border-border/60 bg-surface p-4">
          <View className="flex-row items-center justify-between">
            <Text tone="muted">Spent in groups</Text>
            <Money
              minor={convertMapTo(spend, currency, rates).total}
              currency={currency}
              variant="title"
              weight="bold"
            />
          </View>
          {topCat ? (
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-1.5">
                <Icon
                  icon={categoryIcon(topCat[0])}
                  size={15}
                  tone="muted-fg"
                />
                <Text tone="muted">
                  Most on {getCategory(topCat[0]).label.toLowerCase()}
                </Text>
              </View>
              <Money
                minor={topCat[1]}
                currency={currency}
                variant="label"
                weight="semibold"
              />
            </View>
          ) : null}
          <View className="gap-2">
            <Meter
              label="You gave"
              value={g}
              max={max}
              currency={currency}
              tone="primary"
            />
            <Meter
              label="You received"
              value={r}
              max={max}
              currency={currency}
              tone="credit"
            />
          </View>
          <Text variant="caption" tone="muted">
            Other currencies are converted at your saved rates, so these are
            close, not exact.
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function Meter({
  label,
  value,
  max,
  currency,
  tone,
}: {
  label: string;
  value: number;
  max: number;
  currency: string;
  /** Money you gave isn't a debt, so it takes the accent, not red. */
  tone: "primary" | "credit";
}) {
  return (
    <View className="gap-1">
      <View className="flex-row justify-between">
        <Text variant="label" tone="muted">
          {label}
        </Text>
        <Money
          minor={value}
          currency={currency}
          variant="label"
          weight="semibold"
        />
      </View>
      <View className="h-2 overflow-hidden rounded-full bg-muted">
        <View
          className={cn(
            "h-2 rounded-full",
            tone === "primary" ? "bg-primary" : "bg-credit",
          )}
          style={{ width: `${(value / max) * 100}%` }}
        />
      </View>
    </View>
  );
}
