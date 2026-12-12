import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { computeSplit, type SplitMethod } from '@/domain/split';
import { formatMinor, parseAmount, toDecimalString } from '@/domain/money';
import { getCurrency } from '@/domain/currency';
import type { GroupMember } from '@/domain/types';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { InlineNumber, Stepper } from '@/ui/Inputs';
import { Amount } from '@/ui/Money';
import { PressableScale } from '@/ui/PressableScale';
import { Segmented } from '@/ui/Segmented';
import { Text } from '@/ui/Text';

export const SPLIT_METHODS: { value: SplitMethod; label: string }[] = [
  { value: 'equal', label: 'Equally' },
  { value: 'exact', label: 'Exact' },
  { value: 'percent', label: '%' },
  { value: 'shares', label: 'Shares' },
  { value: 'adjustment', label: 'Adjust' },
];

export const SPLIT_HELP: Record<SplitMethod, string> = {
  equal: 'Everyone ticked pays the same.',
  exact: 'Type what each person owes.',
  percent: 'Give each person a percentage of the total.',
  shares: 'Give each person a number of shares, like 2 for a couple.',
  adjustment: 'Split equally, then add or take off an amount for someone.',
};

export const nameOfMember = (m: GroupMember) => (m.kind === 'you' ? 'You' : m.displayName);

/**
 * Splits a total between the people ticked, five ways. Reports the shares
 * (always adding up to the total exactly) or null while they don't add up.
 */
export function SplitEditor({
  total,
  currency,
  participants,
  method,
  onMethodChange,
  onResult,
  initialShares,
}: {
  total: number;
  currency: string;
  participants: GroupMember[];
  method: SplitMethod;
  onMethodChange: (m: SplitMethod) => void;
  onResult: (shares: Record<string, number> | null) => void;
  initialShares?: Record<string, number> | undefined;
}) {
  const { c } = useTheme();
  const meta = getCurrency(currency);
  const idKey = participants.map((p) => p.id).join(',');
  const ids = useMemo(() => (idKey ? idKey.split(',') : []), [idKey]);

  const [exact, setExact] = useState<Record<string, string>>(() =>
    initialShares ? Object.fromEntries(Object.entries(initialShares).map(([k, v]) => [k, toDecimalString(v, currency)])) : {},
  );
  const [percent, setPercent] = useState<Record<string, string>>(() => {
    if (!initialShares || total <= 0) return {};
    return Object.fromEntries(Object.entries(initialShares).map(([k, v]) => [k, String(Math.round((v / total) * 10000) / 100)]));
  });
  const [weights, setWeights] = useState<Record<string, number>>(() => Object.fromEntries(participants.map((p) => [p.id, p.defaultWeight ?? 1])));
  const [adjust, setAdjust] = useState<Record<string, string>>({});

  // People ticked after the editor opened start with their usual weight.
  const [seenIds, setSeenIds] = useState(idKey);
  if (seenIds !== idKey) {
    setSeenIds(idKey);
    const missing = participants.filter((p) => weights[p.id] == null);
    if (missing.length > 0) {
      const next = { ...weights };
      for (const p of missing) next[p.id] = p.defaultWeight ?? 1;
      setWeights(next);
    }
  }

  const result = useMemo<{ shares: Record<string, number> | null; error?: string }>(() => {
    if (ids.length === 0 || total <= 0) return { shares: null, error: 'Add an amount and pick who shares it.' };
    try {
      if (method === 'equal') return { shares: computeSplit({ method: 'equal', total, participantIds: ids }).shares };
      if (method === 'shares') {
        const w = Object.fromEntries(ids.map((id) => [id, Math.max(0, Math.floor(weights[id] ?? 1))]));
        return { shares: computeSplit({ method: 'shares', total, participantIds: ids, shares: w }).shares };
      }
      if (method === 'exact') {
        const ex = Object.fromEntries(ids.map((id) => [id, safeParse(exact[id], currency)]));
        const sum = Object.values(ex).reduce((a, b) => a + b, 0);
        if (sum !== total) {
          const left = total - sum;
          return { shares: null, error: left > 0 ? `${fmt(left, currency)} left to assign` : `${fmt(-left, currency)} too much` };
        }
        return { shares: computeSplit({ method: 'exact', total, participantIds: ids, exact: ex }).shares };
      }
      if (method === 'percent') {
        const bp = Object.fromEntries(ids.map((id) => [id, Math.round((parseFloat(normalizeDecimal(percent[id] || '0')) || 0) * 100)]));
        const sum = Object.values(bp).reduce((a, b) => a + b, 0);
        if (sum !== 10000) return { shares: null, error: `${(sum / 100).toFixed(2)}% so far, it needs to be 100%` };
        return { shares: computeSplit({ method: 'percent', total, participantIds: ids, basisPoints: bp }).shares };
      }
      const adj = Object.fromEntries(ids.map((id) => [id, safeParse(adjust[id], currency)]));
      return { shares: computeSplit({ method: 'adjustment', total, participantIds: ids, adjustments: adj }).shares };
    } catch (e) {
      return { shares: null, error: e instanceof Error ? e.message : 'This split doesn’t work' };
    }
  }, [method, total, ids, exact, percent, weights, adjust, currency]);

  const key = result.shares ? JSON.stringify(result.shares) : null;
  useEffect(() => {
    onResult(result.shares);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const fillRest = () => {
    if (ids.length === 0) return;
    const last = ids[ids.length - 1]!;
    if (method === 'percent') {
      let sum = 0;
      for (const id of ids.slice(0, -1)) sum += parseFloat(normalizeDecimal(percent[id] || '0')) || 0;
      setPercent({ ...percent, [last]: String(Math.max(0, Math.round((100 - sum) * 100) / 100)) });
    } else if (method === 'exact') {
      let sum = 0;
      for (const id of ids.slice(0, -1)) sum += safeParse(exact[id], currency);
      setExact({ ...exact, [last]: toDecimalString(Math.max(0, total - sum), currency) });
    }
  };

  return (
    <View style={{ gap: space.md }}>
      <Segmented options={SPLIT_METHODS} value={method} onChange={onMethodChange} label="How to split" />
      <Text variant="caption" tone="muted">
        {SPLIT_HELP[method]}
      </Text>
      <View style={{ gap: space.xs }}>
        {participants.map((m) => {
          const share = result.shares?.[m.id];
          const name = nameOfMember(m);
          return (
            <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: c.muted, borderRadius: radius.md, paddingVertical: 8, paddingHorizontal: 10, minHeight: 52 }}>
              <Avatar name={m.displayName} size={30} />
              <Text style={{ flex: 1 }} numberOfLines={1}>
                {name}
              </Text>
              {method === 'exact' ? <InlineNumber label={`Amount for ${name}`} value={exact[m.id] ?? ''} onChangeText={(v) => setExact((s) => ({ ...s, [m.id]: v }))} prefix={meta.symbol ?? meta.code} /> : null}
              {method === 'percent' ? <InlineNumber label={`Percent for ${name}`} value={percent[m.id] ?? ''} onChangeText={(v) => setPercent((s) => ({ ...s, [m.id]: v }))} suffix="%" width={84} /> : null}
              {method === 'adjustment' ? <InlineNumber label={`Adjustment for ${name}`} value={adjust[m.id] ?? ''} onChangeText={(v) => setAdjust((s) => ({ ...s, [m.id]: v }))} prefix="±" width={96} keyboardType="numbers-and-punctuation" /> : null}
              {method === 'shares' ? <Stepper label={`Shares for ${name}`} value={Math.max(0, Math.floor(weights[m.id] ?? 1))} onChange={(v) => setWeights((s) => ({ ...s, [m.id]: v }))} /> : null}
              {method !== 'exact' ? (
                <View style={{ minWidth: 76, alignItems: 'flex-end' }}>{share != null ? <Amount minor={share} currency={currency} variant="label" /> : <Text tone="muted">—</Text>}</View>
              ) : null}
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Text variant="caption" tone={result.error ? 'debt' : 'credit'} style={{ flex: 1 }} accessibilityLiveRegion="polite">
          {result.error ?? `Adds up to ${formatMinor(total, currency)}`}
        </Text>
        {(method === 'percent' || method === 'exact') && result.error ? (
          <PressableScale onPress={fillRest} accessibilityLabel="Give the rest to the last person" style={{ paddingVertical: 6, paddingHorizontal: 10, borderRadius: 999, backgroundColor: c.primarySoft }}>
            <Text variant="caption" tone="primary">
              Fill the rest
            </Text>
          </PressableScale>
        ) : null}
      </View>
    </View>
  );
}

export function safeParse(v: string | undefined, currency: string): number {
  if (!v || v.trim() === '') return 0;
  try {
    return parseAmount(normalizeDecimal(v), currency);
  } catch {
    return 0;
  }
}

/** "12,5" typed on a French keyboard means 12.5, but "1,000" stays a thousand. */
export function normalizeDecimal(v: string): string {
  const t = v.trim();
  return !t.includes('.') && /^-?\d*,\d{1,2}$/.test(t) ? t.replace(',', '.') : t;
}

function fmt(minor: number, currency: string): string {
  return formatMinor(minor, currency, undefined, { signDisplay: 'never' });
}
