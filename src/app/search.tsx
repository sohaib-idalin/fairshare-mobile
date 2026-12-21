import { useState } from "react";
import { ScrollView, View } from "react-native";
import { router, type Href } from "expo-router";
import {
  ArrowLeftRight,
  Boxes,
  Receipt,
  Search as SearchIcon,
  Settings,
  UserPlus,
  type LucideIcon,
} from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TopBar } from "@/ui/TopBar";
import { Text } from "@/ui/Text";
import { Icon } from "@/ui/Icon";
import { Avatar } from "@/ui/Avatar";
import { Money, BalanceLines } from "@/ui/Money";
import { Badge, EmptyState } from "@/ui/Controls";
import { SearchField } from "@/ui/SearchField";
import { Pressable } from "@/ui/Pressable";
import { categoryIcon } from "@/ui/categoryIcons";
import { cn } from "@/ui/cn";
import { useAppData } from "@/data/useData";
import { combinedNetFor, yourGroupNet } from "@/data/select";
import { getCategory } from "@/domain/categories";
import { humaneDate } from "@/lib/dates";
import { useQuickAdd, type QuickAddFlow } from "@/features/quickadd/store";
import { search } from "@/features/search/find";

const ACTIONS: {
  label: string;
  icon: LucideIcon;
  flow?: NonNullable<QuickAddFlow>;
  href?: Href;
}[] = [
  { label: "Add expense", icon: Receipt, flow: { type: "pickGroup" } },
  {
    label: "Add transaction",
    icon: ArrowLeftRight,
    flow: { type: "pickFriend" },
  },
  { label: "New friend", icon: UserPlus, flow: { type: "newFriend" } },
  { label: "New group", icon: Boxes, flow: { type: "newGroup" } },
  { label: "Settings", icon: Settings, href: "/settings" },
];

/** Friends, groups, expenses and payments, found by name, note, category or amount. */
export default function Search() {
  const data = useAppData();
  const insets = useSafeAreaInsets();
  const quickAdd = useQuickAdd((s) => s.open);
  const [q, setQ] = useState("");
  const r = search(data, q);
  const count =
    r.friends.length +
    r.groups.length +
    r.expenses.length +
    r.transactions.length;
  const actions = q.trim()
    ? ACTIONS.filter((a) =>
        a.label.toLowerCase().includes(q.trim().toLowerCase()),
      )
    : ACTIONS;

  const run = (a: (typeof ACTIONS)[number]) => {
    if (a.flow) {
      router.back();
      quickAdd(a.flow);
    } else if (a.href) router.navigate(a.href);
  };

  return (
    <View className="flex-1 bg-bg">
      <TopBar back title="Search" />
      <View className="px-5 pb-3">
        <SearchField
          value={q}
          onChange={setQ}
          placeholder="Names, notes, amounts"
          autoFocus
          testID="search-input"
        />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: insets.bottom + 32,
          gap: 20,
        }}
      >
        {actions.length > 0 ? (
          <Section title={q.trim() ? "Actions" : "Do something"}>
            {actions.map((a, i) => (
              <Row
                key={a.label}
                first={i === 0}
                onPress={() => run(a)}
                leading={<Lead icon={a.icon} />}
                title={a.label}
              />
            ))}
          </Section>
        ) : null}

        {q.trim() && count === 0 && actions.length === 0 ? (
          <EmptyState
            icon={SearchIcon}
            title={`Nothing found for “${q.trim()}”`}
            body="Try part of a name, a word from a note, or an amount like 120."
          />
        ) : null}

        {r.friends.length > 0 ? (
          <Section title="Friends">
            {r.friends.map((f, i) => (
              <Row
                key={f.id}
                first={i === 0}
                testID={`search-friend-${f.name}`}
                onPress={() => router.push(`/friend/${f.id}`)}
                leading={
                  <Avatar name={f.name} color={f.avatarColor} size={36} />
                }
                title={f.name}
                badge={f.archived ? "Archived" : undefined}
                trailing={
                  <BalanceLines
                    map={combinedNetFor(data, f.id)}
                    emptyLabel=""
                    variant="label"
                  />
                }
              />
            ))}
          </Section>
        ) : null}

        {r.groups.length > 0 ? (
          <Section title="Groups">
            {r.groups.map((g, i) => (
              <Row
                key={g.id}
                first={i === 0}
                onPress={() => router.push(`/group/${g.id}`)}
                leading={<Avatar name={g.name} emoji={g.emoji} size={36} />}
                title={g.name}
                badge={g.archived ? "Archived" : undefined}
                trailing={
                  <BalanceLines
                    map={yourGroupNet(data, g.id)}
                    emptyLabel=""
                    variant="label"
                  />
                }
              />
            ))}
          </Section>
        ) : null}

        {r.expenses.length > 0 ? (
          <Section title="Expenses">
            {r.expenses.map(({ expense: e, group }, i) => (
              <Row
                key={e.id}
                first={i === 0}
                onPress={() =>
                  router.push(`/group/${group.id}?expense=${e.id}`)
                }
                leading={<Lead icon={categoryIcon(e.category)} />}
                title={e.title || getCategory(e.category).label}
                subtitle={`${group.name} · ${humaneDate(e.occurredOn)}`}
                trailing={
                  <Money
                    minor={e.amountMinor}
                    currency={e.currency}
                    variant="label"
                    weight="semibold"
                  />
                }
              />
            ))}
          </Section>
        ) : null}

        {r.transactions.length > 0 ? (
          <Section title="Payments with friends">
            {r.transactions.map(({ txn: t, friend }, i) => (
              <Row
                key={t.id}
                first={i === 0}
                onPress={() => router.push(`/friend/${friend.id}`)}
                leading={<Lead icon={ArrowLeftRight} />}
                title={t.note || friend.name}
                subtitle={`${friend.name} · ${humaneDate(t.occurredOn)}`}
                trailing={
                  <Money
                    minor={t.amountMinor}
                    currency={t.currency}
                    variant="label"
                    weight="semibold"
                  />
                }
              />
            ))}
          </Section>
        ) : null}
      </ScrollView>
    </View>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View className="gap-2">
      <Text variant="label" weight="semibold" tone="muted" className="px-1">
        {title}
      </Text>
      <View className="overflow-hidden rounded-lg border border-border/50 bg-surface">
        {children}
      </View>
    </View>
  );
}

function Lead({ icon }: { icon: LucideIcon }) {
  return (
    <View className="h-9 w-9 items-center justify-center rounded-full bg-primary-soft">
      <Icon icon={icon} size={17} tone="primary" />
    </View>
  );
}

function Row({
  first,
  onPress,
  leading,
  title,
  subtitle,
  trailing,
  badge,
  testID,
}: {
  first: boolean;
  onPress: () => void;
  leading: React.ReactNode;
  title: string;
  subtitle?: string | undefined;
  trailing?: React.ReactNode;
  badge?: string | undefined;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      testID={testID}
      className={cn(
        "min-h-[56px] flex-row items-center gap-3 px-4 py-2.5",
        !first && "border-t border-border/50",
      )}
    >
      {leading}
      <View className="min-w-0 flex-1">
        <View className="flex-row items-center gap-2">
          <Text weight="medium" numberOfLines={1} className="shrink">
            {title}
          </Text>
          {badge ? <Badge label={badge} tone="muted" /> : null}
        </View>
        {subtitle ? (
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing}
    </Pressable>
  );
}
