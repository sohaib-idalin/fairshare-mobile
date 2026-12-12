import { useMemo, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import type { Expense, GroupMember } from '@/domain/types';
import { getCategory } from '@/shared/lib/categories';
import { humaneDate, startOfMonthISO, startOfWeekISO } from '@/shared/lib/dates';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { Chip, ChipRow } from '@/ui/Chip';
import { CategoryIcon, Paperclip, SlidersHorizontal, X } from '@/ui/Icon';
import { CalendarSheet, SearchBox } from '@/ui/Pickers';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';
import { motion } from '@/ui/motion';

export interface ExpenseFilterState {
  query: string;
  memberId: string;
  category: string;
  from: string;
  to: string;
  withAttachment: boolean;
}

export const EMPTY_FILTERS: ExpenseFilterState = { query: '', memberId: '', category: '', from: '', to: '', withAttachment: false };

export function filtersActive(f: ExpenseFilterState): number {
  return [f.query, f.memberId, f.category, f.from, f.to, f.withAttachment ? '1' : ''].filter(Boolean).length;
}

/** Keeps the expenses that match every filter. `attachmentOwners` holds ids that have receipts. */
export function applyExpenseFilters(expenses: Expense[], f: ExpenseFilterState, attachmentOwners: Set<string>, memberName: (id: string) => string): Expense[] {
  const q = f.query.trim().toLowerCase();
  return expenses.filter((e) => {
    if (f.memberId && !e.payers.some((p) => p.memberId === f.memberId) && !e.splits.some((s) => s.memberId === f.memberId)) return false;
    if (f.category && e.category !== f.category) return false;
    if (f.from && e.occurredOn < f.from) return false;
    if (f.to && e.occurredOn > f.to) return false;
    if (f.withAttachment && !attachmentOwners.has(e.id)) return false;
    if (q) {
      const hay = [e.title ?? '', e.note ?? '', getCategory(e.category).label, ...e.payers.map((p) => memberName(p.memberId))].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

/** Search box with a button that opens filters by person, category, dates and receipts. */
export function ExpenseFilters({ value, onChange, members, categoriesInUse }: { value: ExpenseFilterState; onChange: (next: ExpenseFilterState) => void; members: GroupMember[]; categoriesInUse: string[] }) {
  const { c, reduceMotion } = useTheme();
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);
  const weekStart = useSettings((s) => s.weekStart);
  const active = filtersActive(value);
  const set = (patch: Partial<ExpenseFilterState>) => onChange({ ...value, ...patch });
  const categories = useMemo(() => categoriesInUse.map((k) => getCategory(k)), [categoriesInUse]);
  const thisWeek = startOfWeekISO(new Date(), weekStart);
  const thisMonth = startOfMonthISO(new Date());

  return (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <SearchBox value={value.query} onChangeText={(query) => set({ query })} placeholder="Search title, note, payer" />
        </View>
        <PressableScale
          accessibilityLabel={active ? `Filters, ${active} on` : 'Filters'}
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen((v) => !v)}
          style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: active || open ? c.primarySoft : c.muted }}
        >
          <SlidersHorizontal size={18} color={active || open ? c.primary : c.mutedFg} />
          {active ? (
            <View style={{ position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
              <Text variant="caption" tone="onPrimary" style={{ fontSize: 11, lineHeight: 14 }}>
                {active}
              </Text>
            </View>
          ) : null}
        </PressableScale>
      </View>
      {open ? (
        <Animated.View entering={motion(FadeIn.duration(160), reduceMotion)} exiting={motion(FadeOut.duration(120), reduceMotion)} style={{ gap: space.md, backgroundColor: c.surface, borderRadius: radius.lg, padding: space.md }}>
          <View style={{ gap: 6 }}>
            <Text variant="label" tone="muted">
              Person
            </Text>
            <ChipRow label="Person">
              {members.map((m) => (
                <Chip key={m.id} label={m.kind === 'you' ? 'You' : m.displayName} role="radio" active={value.memberId === m.id} onPress={() => set({ memberId: value.memberId === m.id ? '' : m.id })} icon={<Avatar name={m.displayName} size={20} />} />
              ))}
            </ChipRow>
          </View>
          {categories.length ? (
            <View style={{ gap: 6 }}>
              <Text variant="label" tone="muted">
                Category
              </Text>
              <ChipRow label="Category">
                {categories.map((cat) => (
                  <Chip key={cat.key} label={cat.label} role="radio" active={value.category === cat.key} onPress={() => set({ category: value.category === cat.key ? '' : cat.key })} icon={(fg) => <CategoryIcon category={cat.key} color={fg} size={14} />} />
                ))}
              </ChipRow>
            </View>
          ) : null}
          <View style={{ gap: 6 }}>
            <Text variant="label" tone="muted">
              When
            </Text>
            <ChipRow label="When">
              <Chip label="This week" role="radio" active={value.from === thisWeek && !value.to} onPress={() => set({ from: thisWeek, to: '' })} />
              <Chip label="This month" role="radio" active={value.from === thisMonth && !value.to} onPress={() => set({ from: thisMonth, to: '' })} />
              <Chip label={value.from ? `From ${humaneDate(value.from)}` : 'From…'} active={!!value.from && value.from !== thisWeek && value.from !== thisMonth} onPress={() => setPicking('from')} />
              <Chip label={value.to ? `To ${humaneDate(value.to)}` : 'To…'} active={!!value.to} onPress={() => setPicking('to')} />
              {value.from || value.to ? <Chip label="Any date" onPress={() => set({ from: '', to: '' })} /> : null}
            </ChipRow>
          </View>
          <ChipRow>
            <Chip label="Has a receipt" role="checkbox" active={value.withAttachment} onPress={() => set({ withAttachment: !value.withAttachment })} icon={(fg) => <Paperclip size={14} color={fg} />} />
          </ChipRow>
          {active ? (
            <PressableScale onPress={() => onChange(EMPTY_FILTERS)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingVertical: 6 }}>
              <X size={14} color={c.primary} />
              <Text variant="label" tone="primary">
                Clear filters
              </Text>
            </PressableScale>
          ) : null}
        </Animated.View>
      ) : null}
      <CalendarSheet
        visible={picking !== null}
        onClose={() => setPicking(null)}
        value={(picking === 'to' ? value.to : value.from) || new Date().toISOString().slice(0, 10)}
        onPick={(iso) => {
          set(picking === 'to' ? { to: iso } : { from: iso });
          setPicking(null);
        }}
      />
    </View>
  );
}

/** The ids of every expense or payment that has at least one receipt. */
export function attachmentOwnerSet(rows: { ownerId: string; deletedAt?: string | null }[] | undefined): Set<string> {
  return new Set((rows ?? []).filter((r) => !r.deletedAt).map((r) => r.ownerId));
}
