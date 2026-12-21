import { useState } from "react";
import { View } from "react-native";
import { ArrowRight, CheckCheck, HandCoins } from "lucide-react-native";
import { Text } from "@/ui/Text";
import { Button } from "@/ui/Button";
import { Avatar } from "@/ui/Avatar";
import { Money, BalanceLines } from "@/ui/Money";
import Animated, {
  FadeIn,
  FadeOut,
  LayoutAnimationConfig,
  LinearTransition,
  ReduceMotion,
} from "react-native-reanimated";
import { EASE_EMPHASIZED } from "@/ui/motion";
import { Switch, SectionHeader } from "@/ui/Controls";
import { Icon } from "@/ui/Icon";
import { cn } from "@/ui/cn";
import {
  groupMemberNets,
  groupPairwise,
  groupSettlePlan,
  nonZero,
} from "@/domain/balance";
import type { Expense, GroupMember } from "@/domain/types";
import type { SettleSeed } from "../GroupSettleForm";

/**
 * Who stands where, and the fewest payments that square everyone. The plan
 * comes from live balances, so recording any of it moves the numbers above.
 */
export function BalancesTab({
  expenses,
  members,
  onRecord,
  onSettleAll,
  onManual,
}: {
  expenses: Expense[];
  members: GroupMember[];
  onRecord: (seed: SettleSeed) => void;
  onSettleAll: (plan: SettleSeed[]) => void;
  onManual: () => void;
}) {
  const [pairwise, setPairwise] = useState(false);
  const nets = groupMemberNets(expenses);
  const nameOf = (id: string) =>
    members.find((m) => m.id === id)?.displayName ?? "Someone";
  const isYou = (id: string) =>
    members.find((m) => m.id === id)?.kind === "you";
  const rows = members
    .map((m) => ({ m, net: nonZero(nets[m.id] ?? {}) }))
    .sort(
      (a, b) =>
        Math.max(0, ...Object.values(b.net).map(Math.abs)) -
        Math.max(0, ...Object.values(a.net).map(Math.abs)),
    );

  const plan: SettleSeed[] = pairwise
    ? groupPairwise(expenses).map((p) => ({
        from: p.debtor,
        to: p.creditor,
        amountMinor: p.amount,
        currency: p.currency,
      }))
    : groupSettlePlan(expenses).map((t) => ({
        from: t.from,
        to: t.to,
        amountMinor: t.amount,
        currency: t.currency,
      }));

  return (
    <View className="gap-5">
      <View className="overflow-hidden rounded-lg border border-border/60 bg-surface">
        {rows.map(({ m, net }, i) => (
          <View
            key={m.id}
            className={cn(
              "min-h-[60px] flex-row items-center gap-3 px-4 py-3",
              i > 0 && "border-t border-border/50",
            )}
            testID={`balance-${m.displayName}`}
          >
            <Avatar name={m.displayName} size={36} />
            <View className="min-w-0 flex-1">
              <Text variant="title" numberOfLines={1}>
                {m.kind === "you" ? "You" : m.displayName}
              </Text>
              <Text variant="caption" tone="muted">
                {Object.keys(net).length === 0
                  ? "Even"
                  : Object.values(net).some((v) => v > 0)
                    ? "Gets back"
                    : "Owes"}
              </Text>
            </View>
            {m.kind === "you" ? (
              <BalanceLines map={net} emptyLabel="Settled" />
            ) : (
              // Green and red mean money to or from you everywhere in the app,
              // so other people's group totals stay in plain ink; the word
              // under their name says which way it goes.
              <OthersBalance map={net} />
            )}
          </View>
        ))}
      </View>

      <View className="gap-2">
        <SectionHeader
          title={pairwise ? "Who owes whom" : "Fewest payments to settle"}
        />
        <View className="flex-row items-center justify-between gap-3">
          <Text variant="caption" tone="muted" className="flex-1">
            Show every pair instead of the fewest payments
          </Text>
          <Switch
            value={pairwise}
            onChange={setPairwise}
            label="Show every pair instead of the fewest payments"
          />
        </View>
        {plan.length === 0 ? (
          <View className="flex-row items-center gap-3 rounded-lg bg-credit/10 px-4 py-4">
            <Icon icon={CheckCheck} size={20} tone="credit" />
            <Text weight="medium">Everyone is settled up.</Text>
          </View>
        ) : (
          <LayoutAnimationConfig skipEntering>
          <View className="overflow-hidden rounded-lg border border-border/60 bg-surface">
            {plan.map((p, i) => (
              <Animated.View
                key={`${p.from}-${p.to}-${p.currency}`}
                // A recorded payment's row fades out and the rest close up.
                entering={FadeIn.duration(220).reduceMotion(ReduceMotion.System)}
                exiting={FadeOut.duration(160).reduceMotion(ReduceMotion.System)}
                layout={LinearTransition.duration(260).easing(EASE_EMPHASIZED).reduceMotion(ReduceMotion.System)}
              >
              <View
                className={cn(
                  "flex-row items-center gap-3 px-4 py-3",
                  i > 0 && "border-t border-border/50",
                )}
              >
                <View className="min-w-0 flex-1 gap-1">
                  <View className="flex-row flex-wrap items-center gap-1.5">
                    <Text weight="semibold" numberOfLines={1}>
                      {isYou(p.from) ? "You" : nameOf(p.from)}
                    </Text>
                    <Icon icon={ArrowRight} size={14} tone="muted-fg" />
                    <Text weight="semibold" numberOfLines={1}>
                      {isYou(p.to) ? "You" : nameOf(p.to)}
                    </Text>
                  </View>
                  <Money
                    minor={p.amountMinor}
                    currency={p.currency}
                    variant="title"
                    color={
                      isYou(p.from) ? "debt" : isYou(p.to) ? "credit" : "fg"
                    }
                  />
                </View>
                <Button
                  label="Record"
                  size="sm"
                  variant="tonal"
                  onPress={() => onRecord(p)}
                  testID={`settle-record-${nameOf(p.from)}-${nameOf(p.to)}`}
                />
              </View>
              </Animated.View>
            ))}
          </View>
          </LayoutAnimationConfig>
        )}
        {plan.length > 1 ? (
          <Button
            label={`Settle all ${plan.length}`}
            icon={CheckCheck}
            onPress={() => onSettleAll(plan)}
            testID="settle-all"
          />
        ) : null}
        <Button
          label="Record a different payment"
          icon={HandCoins}
          variant="ghost"
          onPress={onManual}
          testID="settle-manual"
        />
      </View>
    </View>
  );
}

/** Another member's balance in the group: the amount without a sign, in plain ink. */
function OthersBalance({ map }: { map: Record<string, number> }) {
  const entries = Object.entries(map).filter(([, v]) => v !== 0);
  if (entries.length === 0)
    return (
      <Text variant="label" tone="muted" weight="normal">
        Settled
      </Text>
    );
  return (
    <View className="items-end">
      {entries.map(([cur, v]) => (
        <Money key={cur} minor={Math.abs(v)} currency={cur} variant="title" />
      ))}
    </View>
  );
}
