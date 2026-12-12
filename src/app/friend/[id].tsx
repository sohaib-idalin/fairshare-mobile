import { motion } from '@/ui/motion';
import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { deleteTransaction, restoreTransaction } from '@/data/repos';
import { combinedNetFor, directNetFor, friendGroupDerived, friendTxns } from '@/data/select';
import { useAppData } from '@/data/useData';
import type { FriendTransaction } from '@/domain/types';
import { dayLabel } from '@/shared/lib/dates';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Confetti } from '@/ui/Confetti';
import { ArrowDownLeft, ArrowUpRight, Handshake, UsersRound } from '@/ui/Icon';
import { Amount, BalanceLines } from '@/ui/Money';
import { Screen, SectionLabel } from '@/ui/Screen';
import { SwipeRow } from '@/ui/SwipeRow';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { SettleSheet, TransactionSheet } from '@/features/FriendSheets';
import { FriendSyncCard } from '@/features/Cloud';
import { enter, layout } from '@/features/rows';
import { PressableScale } from '@/ui/PressableScale';

/** From your side: positive means the friend owes you more after this. */
function signedFor(t: FriendTransaction): number {
  if (t.type === 'give') return t.amountMinor;
  if (t.type === 'receive') return -t.amountMinor;
  return t.settlementPayer === 'friend' ? -t.amountMinor : t.amountMinor;
}

function txnLabel(t: FriendTransaction, name: string): string {
  if (t.type === 'settlement') return t.settlementPayer === 'friend' ? `${name} paid you back` : `You paid ${name} back`;
  return t.note || (t.type === 'give' ? 'You paid' : `${name} paid`);
}

export default function FriendScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useAppData();
  const { c, reduceMotion } = useTheme();
  const [sheet, setSheet] = useState<null | 'give' | 'receive' | 'settle'>(null);
  const [party, setParty] = useState(0);
  const friend = data?.friends.find((f) => f.id === id && !f.deletedAt);

  if (!data) return null;
  if (!friend) {
    return (
      <Screen title="Not found" back tabPadding={false}>
        <Text tone="muted">This friend was removed.</Text>
      </Screen>
    );
  }

  const combined = combinedNetFor(data, friend.id);
  const direct = directNetFor(data, friend.id);
  const groups = friendGroupDerived(data, friend.id);
  const txns = friendTxns(data, friend.id);
  const settled = Object.keys(combined).length === 0;

  return (
    <View style={{ flex: 1 }}>
      <Screen title={friend.name} back tabPadding={false}>
        <Animated.View entering={motion(ZoomIn.springify().damping(14), reduceMotion)} style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.md }}>
          <Avatar name={friend.name} color={friend.avatarColor} size={84} />
          <Text tone="muted">{settled ? 'You’re all square' : Object.values(combined).some((v) => v > 0) ? `${friend.name} owes you` : `You owe ${friend.name}`}</Text>
          <BalanceLines map={combined} variant="title" align="left" emptyLabel="" />
        </Animated.View>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Button style={{ flex: 1 }} kind="tonal" label="I paid" icon={<ArrowUpRight size={18} color={c.primary} />} onPress={() => setSheet('give')} />
          <Button style={{ flex: 1 }} kind="tonal" label={`${friend.name} paid`} icon={<ArrowDownLeft size={18} color={c.primary} />} onPress={() => setSheet('receive')} />
        </View>
        {Object.keys(direct).length ? <Button label="Settle up" icon={<Handshake size={18} color={c.primaryFg} />} onPress={() => setSheet('settle')} /> : null}

        <FriendSyncCard friend={friend} />

        {groups.length ? <SectionLabel>In groups</SectionLabel> : null}
        {groups.map((g, i) => (
          <Animated.View key={g.group.id} entering={enter(i, reduceMotion)}>
            <PressableScale onPress={() => router.push(`/group/${g.group.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: c.surface, borderRadius: radius.lg, padding: space.md }}>
              <UsersRound size={20} color={c.primary} />
              <Text variant="bodyStrong" style={{ flex: 1 }}>
                {g.group.name}
              </Text>
              <BalanceLines map={g.net} />
            </PressableScale>
          </Animated.View>
        ))}

        <SectionLabel>Between you two</SectionLabel>
        {txns.length === 0 ? (
          <Text tone="muted">Nothing yet. Tap “I paid” when you cover something for {friend.name}.</Text>
        ) : (
          txns.map((t, i) => (
            <Animated.View key={t.id} entering={enter(i, reduceMotion)} layout={layout}>
              <SwipeRow
                onDelete={() => {
                  void deleteTransaction(t.id);
                  toast('Deleted', { label: 'Undo', run: () => void restoreTransaction(t.id) });
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: c.surface, borderRadius: radius.lg, padding: space.md }}>
                  <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: t.type === 'settlement' ? c.creditSoft : c.muted, alignItems: 'center', justifyContent: 'center' }}>
                    {t.type === 'settlement' ? <Handshake size={18} color={c.credit} /> : signedFor(t) > 0 ? <ArrowUpRight size={18} color={c.fg} /> : <ArrowDownLeft size={18} color={c.fg} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyStrong" numberOfLines={1}>
                      {txnLabel(t, friend.name)}
                    </Text>
                    <Text variant="caption" tone="muted">
                      {dayLabel(t.occurredOn)}
                    </Text>
                  </View>
                  <Amount minor={signedFor(t)} currency={t.currency} signed showPlus />
                </View>
              </SwipeRow>
            </Animated.View>
          ))
        )}
        {txns.length ? (
          <Animated.View entering={motion(FadeIn.delay(400), reduceMotion)}>
            <Text variant="caption" tone="muted" center>
              Swipe left on a line to delete it.
            </Text>
          </Animated.View>
        ) : null}
      </Screen>
      <TransactionSheet visible={sheet === 'give' || sheet === 'receive'} initial={sheet === 'receive' ? 'receive' : 'give'} onClose={() => setSheet(null)} friend={friend} />
      <SettleSheet
        visible={sheet === 'settle'}
        onClose={() => setSheet(null)}
        friend={friend}
        directNet={direct}
        onSettled={() => {
          setParty((n) => n + 1);
          toast(`Settled up with ${friend.name}`);
        }}
      />
      <Confetti run={party} />
    </View>
  );
}
