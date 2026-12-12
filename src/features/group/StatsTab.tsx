import { useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { db } from '@/data/db';
import { useLiveQuery } from '@/data/useData';
import type { Expense, Group, GroupMember } from '@/domain/types';
import { printGroupStatement } from '@/platform/statement';
import { getCategory } from '@/shared/lib/categories';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Empty } from '@/ui/Empty';
import { ChartPie, Crown, FileText } from '@/ui/Icon';
import { Amount } from '@/ui/Money';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { applyExpenseFilters, attachmentOwnerSet, EMPTY_FILTERS, ExpenseFilters, filtersActive, type ExpenseFilterState } from './ExpenseFilters';

const COLORS = ['#6366F1', '#22C3A6', '#F59E0B', '#EC4899', '#8B5CF6', '#38BDF8', '#F43F5E', '#84CC16'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const nameOf = (m: GroupMember) => (m.kind === 'you' ? 'You' : m.displayName);

function Card({ title, children }: { title?: string; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ backgroundColor: c.surface, borderRadius: radius.lg, padding: space.lg, gap: space.md }}>
      {title ? (
        <Text variant="heading" accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

function Tile({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.surface, borderRadius: radius.lg, padding: space.md, alignItems: 'center', gap: 2 }}>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
      {value}
      {sub ? (
        <Text variant="caption" tone="muted" numberOfLines={1}>
          {sub}
        </Text>
      ) : null}
    </View>
  );
}

function Donut({ segments }: { segments: { value: number; color: string }[] }) {
  const { c } = useTheme();
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  const r = 34;
  const circ = 2 * Math.PI * r;
  const lens = segments.map((s) => (s.value / total) * circ);
  const offsets = lens.map((_, i) => lens.slice(0, i).reduce((a, b) => a + b, 0));
  return (
    <Svg width={92} height={92} viewBox="0 0 92 92" style={{ transform: [{ rotate: '-90deg' }] }}>
      <Circle cx={46} cy={46} r={r} fill="none" stroke={c.muted} strokeWidth={14} />
      {segments.map((s, i) => {
        const len = lens[i] ?? 0;
        return <Circle key={i} cx={46} cy={46} r={r} fill="none" stroke={s.color} strokeWidth={14} strokeDasharray={`${len} ${circ - len}`} strokeDashoffset={-(offsets[i] ?? 0)} />;
      })}
    </Svg>
  );
}

function Sparkline({ points }: { points: number[] }) {
  const { c } = useTheme();
  if (points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const w = 64;
  const h = 24;
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${((i / (points.length - 1)) * w).toFixed(1)},${(h - ((p - min) / span) * h).toFixed(1)}`).join(' ');
  const last = points[points.length - 1]!;
  const zeroY = h - ((0 - min) / span) * h;
  return (
    <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {min < 0 && max > 0 ? <Line x1={0} y1={zeroY} x2={w} y2={zeroY} stroke={c.border} strokeDasharray="2 2" /> : null}
      <Path d={d} fill="none" strokeWidth={1.8} stroke={last >= 0 ? c.credit : c.debt} />
    </Svg>
  );
}

function Bar({ value, max, color, label }: { value: number; max: number; color: string; label: string }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: c.muted, overflow: 'hidden' }}>
        <View style={{ width: `${(value / max) * 100}%`, height: '100%', borderRadius: 4, backgroundColor: color }} />
      </View>
      <Text variant="caption" tone="muted" style={{ width: 64 }}>
        {label}
      </Text>
    </View>
  );
}

/** Spending in the group's currency: totals, who should pay next, months, categories and paid vs fair share. */
export function StatsTab({ group, members, expenses }: { group: Group; members: GroupMember[]; expenses: Expense[] }) {
  const { c } = useTheme();
  const cur = group.currency;
  const [filters, setFilters] = useState<ExpenseFilterState>(EMPTY_FILTERS);
  const [exporting, setExporting] = useState(false);
  const owners = useLiveQuery(() => db.attachments.where('ownerType').equals('expense').toArray(), []);
  const withReceipt = useMemo(() => attachmentOwnerSet(owners), [owners]);
  const memberName = (id: string) => members.find((m) => m.id === id)?.displayName ?? '';
  const scoped = useMemo(() => applyExpenseFilters(expenses, filters, withReceipt, memberName), [expenses, filters, withReceipt, members]); // eslint-disable-line react-hooks/exhaustive-deps
  const categoriesInUse = useMemo(() => [...new Set(expenses.map((e) => e.category).filter((x): x is string => !!x))], [expenses]);
  const spend = useMemo(() => scoped.filter((e) => e.type === 'expense' && e.currency === cur), [scoped, cur]);
  const total = spend.reduce((s, e) => s + e.amountMinor, 0);

  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of spend) map.set(e.category ?? 'other', (map.get(e.category ?? 'other') ?? 0) + e.amountMinor);
    return [...map.entries()].map(([key, v]) => ({ key, v })).sort((a, b) => b.v - a.v);
  }, [spend]);

  const perMember = useMemo(() => {
    const paid = new Map<string, number>();
    const share = new Map<string, number>();
    for (const e of spend) {
      for (const p of e.payers) paid.set(p.memberId, (paid.get(p.memberId) ?? 0) + p.amountMinor);
      for (const s of e.splits) share.set(s.memberId, (share.get(s.memberId) ?? 0) + s.shareMinor);
    }
    return members.map((m) => ({ member: m, paid: paid.get(m.id) ?? 0, share: share.get(m.id) ?? 0 })).filter((r) => r.paid || r.share).sort((a, b) => b.paid - a.paid);
  }, [members, spend]);
  const maxMember = Math.max(1, ...perMember.map((r) => Math.max(r.paid, r.share)));

  const extra = useMemo(() => {
    if (!spend.length) return null;
    const biggest = spend.reduce((a, b) => (b.amountMinor > a.amountMinor ? b : a));
    const dates = spend.map((e) => e.occurredOn).sort();
    const dayCount = Math.max(1, Math.round((Date.parse(dates[dates.length - 1]!) - Date.parse(dates[0]!)) / 86400000) + 1);
    return { biggest, dayCount, perDay: Math.round(total / dayCount), perPerson: members.length ? Math.round(total / members.length) : 0 };
  }, [spend, total, members.length]);

  const byMonth = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of spend) map.set(e.occurredOn.slice(0, 7), (map.get(e.occurredOn.slice(0, 7)) ?? 0) + e.amountMinor);
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, v]) => ({ key, v }));
  }, [spend]);
  const maxMonth = Math.max(1, ...byMonth.map((m) => m.v));

  const history = useMemo(() => {
    const ordered = scoped.filter((e) => e.currency === cur).sort((a, b) => a.occurredOn.localeCompare(b.occurredOn));
    const running = new Map<string, number>();
    const series = new Map<string, number[]>();
    for (const m of members) {
      running.set(m.id, 0);
      series.set(m.id, [0]);
    }
    for (const e of ordered) {
      const sign = e.type === 'income' ? -1 : 1;
      for (const p of e.payers) running.set(p.memberId, (running.get(p.memberId) ?? 0) + sign * p.amountMinor);
      for (const s of e.splits) running.set(s.memberId, (running.get(s.memberId) ?? 0) - sign * s.shareMinor);
      for (const m of members) series.get(m.id)!.push(running.get(m.id) ?? 0);
    }
    return series;
  }, [scoped, members, cur]);

  const whoNext = perMember.length < 2 ? null : [...perMember].sort((a, b) => a.paid - a.share - (b.paid - b.share))[0]!;

  const exportPdf = async () => {
    setExporting(true);
    try {
      if (!(await printGroupStatement(group, members, expenses))) toast('Allow pop-ups to export the statement');
    } catch {
      toast('Couldn’t make the PDF. Try again.');
    } finally {
      setExporting(false);
    }
  };

  const filterBar = <ExpenseFilters value={filters} onChange={setFilters} members={members} categoriesInUse={categoriesInUse} />;
  if (!spend.length) {
    return (
      <View style={{ gap: space.md }}>
        {filterBar}
        <Empty
          icon={<ChartPie size={30} color={c.primary} />}
          title={filtersActive(filters) ? 'Nothing matches' : 'No stats yet'}
          body={filtersActive(filters) ? 'No expense fits those filters.' : `Add expenses in ${cur} to see where the money goes.`}
          {...(filtersActive(filters) ? { action: <Button label="Clear filters" kind="tonal" onPress={() => setFilters(EMPTY_FILTERS)} /> } : {})}
        />
      </View>
    );
  }

  return (
    <View style={{ gap: space.md }}>
      {filterBar}
      <Card>
        <View style={{ alignItems: 'center', gap: 2 }}>
          <Text variant="label" tone="muted">
            Total spent
          </Text>
          <Amount minor={total} currency={cur} variant="display" />
          <Text variant="caption" tone="muted">
            {spend.length} {spend.length === 1 ? 'expense' : 'expenses'}
          </Text>
        </View>
      </Card>
      {extra ? (
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Tile label="Biggest" value={<Amount minor={extra.biggest.amountMinor} currency={cur} />} sub={extra.biggest.title || getCategory(extra.biggest.category).label} />
          <Tile label="Per day" value={<Amount minor={extra.perDay} currency={cur} />} sub={`over ${extra.dayCount} ${extra.dayCount === 1 ? 'day' : 'days'}`} />
          <Tile label="Per person" value={<Amount minor={extra.perPerson} currency={cur} />} sub={`${members.length} people`} />
        </View>
      ) : null}
      {whoNext ? (
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <View>
              <Avatar name={whoNext.member.displayName} size={44} />
              <View style={{ position: 'absolute', top: -8, right: -6, transform: [{ rotate: '-12deg' }] }}>
                <Crown size={18} color="#F59E0B" fill="#F59E0B" />
              </View>
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="label" tone="muted">
                Who could pay next
              </Text>
              <Text variant="bodyStrong">{nameOf(whoNext.member)}</Text>
              <Text variant="caption" tone="muted">
                Has paid the least compared with their share so far. Just a nudge.
              </Text>
            </View>
          </View>
        </Card>
      ) : null}
      {byMonth.length > 1 ? (
        <Card title="Month by month">
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 130 }}>
            {byMonth.slice(-8).map((m) => (
              <View key={m.key} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4 }} accessible accessibilityLabel={`${MONTHS[Number(m.key.slice(5)) - 1]}: ${m.v / 100}`}>
                <View style={{ width: '100%', height: Math.max(4, (m.v / maxMonth) * 90), borderTopLeftRadius: 6, borderTopRightRadius: 6, backgroundColor: c.primary, opacity: 0.85 }} />
                <Text variant="caption" tone="muted">
                  {MONTHS[Number(m.key.slice(5)) - 1]}
                </Text>
              </View>
            ))}
          </View>
        </Card>
      ) : null}
      <Card title="By category">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
          <Donut segments={byCategory.map((x, i) => ({ value: x.v, color: COLORS[i % COLORS.length]! }))} />
          <View style={{ flex: 1, gap: 6 }}>
            {byCategory.slice(0, 6).map((x, i) => (
              <View key={x.key} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS[i % COLORS.length] }} />
                <Text variant="label" style={{ flex: 1 }} numberOfLines={1}>
                  {getCategory(x.key).label}
                </Text>
                <Text variant="label" tone="muted">
                  {Math.round((x.v / total) * 100)}%
                </Text>
              </View>
            ))}
          </View>
        </View>
      </Card>
      <Card title="Paid vs fair share">
        {perMember.map((r, i) => (
          <View key={r.member.id} style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Avatar name={r.member.displayName} size={24} />
              <Text variant="label" style={{ flex: 1 }} numberOfLines={1}>
                {nameOf(r.member)}
              </Text>
              <Text variant="caption" tone="muted">
                paid{' '}
              </Text>
              <Amount minor={r.paid} currency={cur} variant="label" />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <View style={{ flex: 1, gap: 4 }}>
                <Bar value={r.paid} max={maxMember} color={COLORS[i % COLORS.length]!} label="paid" />
                <Bar value={r.share} max={maxMember} color={c.mutedFg} label="fair share" />
              </View>
              <Sparkline points={history.get(r.member.id) ?? []} />
            </View>
          </View>
        ))}
      </Card>
      <Button label="Export a PDF statement" kind="outline" icon={<FileText size={16} color={c.fg} />} onPress={() => void exportPdf()} busy={exporting} />
    </View>
  );
}
