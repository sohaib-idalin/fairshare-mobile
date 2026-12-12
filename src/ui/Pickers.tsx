import { useMemo, useState, type ReactNode } from 'react';
import { TextInput, View } from 'react-native';
import { addDays, addMonths, format, getDaysInMonth, isValid, parseISO, startOfMonth } from 'date-fns';
import { allCurrencies, getCurrency } from '@/domain/currency';
import { addCustomCategory } from '@/data/extras';
import { humaneDate, todayISO, yesterdayISO } from '@/shared/lib/dates';
import { MAX_CATEGORY_LABEL } from '@/shared/lib/categories';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme/theme';
import { font, radius, space } from '@/theme/tokens';
import { Button } from './Button';
import { Chip, ChipRow } from './Chip';
import { Field } from './Field';
import { CategoryIcon, Calendar, Check, ChevronDown, ChevronLeft, ChevronRight, Plus, Search } from './Icon';
import { PressableScale } from './PressableScale';
import { Sheet } from './Sheet';
import { Text } from './Text';
import { toast } from './Toast';
import { noteCurrencyUsed, useCategories } from './hooks';

/** A field-looking button that opens a picker. */
export function PickerButton({ label, value, onPress, icon }: { label: string; value: string; onPress: () => void; icon?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text variant="label" tone="muted">
        {label}
      </Text>
      <PressableScale
        onPress={onPress}
        accessibilityLabel={`${label}: ${value}`}
        scaleTo={0.985}
        style={{ minHeight: 50, borderRadius: radius.md, backgroundColor: c.input, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: space.sm }}
      >
        {icon}
        <Text style={{ flex: 1 }} numberOfLines={1}>
          {value}
        </Text>
        <ChevronDown size={18} color={c.mutedFg} />
      </PressableScale>
    </View>
  );
}

// ---------- Currency ----------

export function CurrencyField({ label = 'Currency', value, onChange, hint }: { label?: string; value: string; onChange: (code: string) => void; hint?: string | undefined }) {
  const [open, setOpen] = useState(false);
  const meta = getCurrency(value);
  return (
    <View style={{ gap: 4 }}>
      <PickerButton label={label} value={`${meta.code} · ${meta.name}`} onPress={() => setOpen(true)} />
      {hint ? (
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      ) : null}
      <CurrencySheet visible={open} onClose={() => setOpen(false)} value={value} onPick={(code) => (onChange(code), setOpen(false))} />
    </View>
  );
}

export function CurrencySheet({ visible, onClose, value, onPick }: { visible: boolean; onClose: () => void; value: string; onPick: (code: string) => void }) {
  const { c } = useTheme();
  const recents = useSettings((s) => s.recentCurrencies);
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const all = allCurrencies();
  const list = q ? all.filter((m) => m.code.toLowerCase().includes(q) || m.name.toLowerCase().includes(q)) : all;
  const pick = (code: string) => {
    noteCurrencyUsed(code);
    setQuery('');
    onPick(code);
  };
  const row = (code: string, key: string) => {
    const m = getCurrency(code);
    const on = code === value;
    return (
      <PressableScale
        key={key}
        onPress={() => pick(code)}
        accessibilityRole="radio"
        accessibilityState={{ selected: on }}
        accessibilityLabel={`${m.code}, ${m.name}`}
        scaleTo={0.985}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 12, paddingHorizontal: space.sm, borderRadius: radius.md, backgroundColor: on ? c.primarySoft : 'transparent' }}
      >
        <Text variant="bodyStrong" style={{ width: 48 }}>
          {m.code}
        </Text>
        <Text tone="muted" style={{ flex: 1 }} numberOfLines={1}>
          {m.name}
        </Text>
        {on ? <Check size={18} color={c.primary} /> : null}
      </PressableScale>
    );
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Currency">
      <SearchBox value={query} onChangeText={setQuery} placeholder="Search currency" />
      {!q && recents.length ? (
        <View>
          <Text variant="label" tone="muted" style={{ marginBottom: 4 }}>
            Recent
          </Text>
          {recents.map((code) => row(code, `r-${code}`))}
          <View style={{ height: 1, backgroundColor: c.border, marginVertical: space.sm }} />
        </View>
      ) : null}
      {list.map((m) => row(m.code, m.code))}
      {list.length === 0 ? (
        <Text tone="muted" center style={{ paddingVertical: space.lg }}>
          No currency matches “{query}”
        </Text>
      ) : null}
    </Sheet>
  );
}

/** A rounded search box with a magnifier. */
export function SearchBox({ value, onChangeText, placeholder, autoFocus }: { value: string; onChangeText: (t: string) => void; placeholder: string; autoFocus?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: c.input, borderRadius: radius.pill, paddingHorizontal: 14, minHeight: 44 }}>
      <Search size={18} color={c.mutedFg} />
      <TextInput
        accessibilityLabel={placeholder}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={c.mutedFg}
        autoFocus={autoFocus ?? false}
        autoCorrect={false}
        style={{ flex: 1, color: c.fg, fontFamily: font.regular, fontSize: 15, paddingVertical: 8 }}
      />
    </View>
  );
}

// ---------- Date ----------

export function DateField({ label = 'Date', value, onChange }: { label?: string; value: string; onChange: (iso: string) => void }) {
  const [open, setOpen] = useState(false);
  const today = todayISO();
  const yesterday = yesterdayISO();
  return (
    <View style={{ gap: 6 }}>
      <Text variant="label" tone="muted">
        {label}
      </Text>
      <ChipRow>
        <Chip label="Today" active={value === today} onPress={() => onChange(today)} role="radio" />
        <Chip label="Yesterday" active={value === yesterday} onPress={() => onChange(yesterday)} role="radio" />
        <Chip
          label={value !== today && value !== yesterday ? humaneDate(value) : 'Pick a date'}
          active={value !== today && value !== yesterday}
          onPress={() => setOpen(true)}
          icon={(fg) => <Calendar size={15} color={fg} />}
        />
      </ChipRow>
      <CalendarSheet visible={open} onClose={() => setOpen(false)} value={value} onPick={(d) => (onChange(d), setOpen(false))} />
    </View>
  );
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function CalendarSheet({ visible, onClose, value, onPick }: { visible: boolean; onClose: () => void; value: string; onPick: (iso: string) => void }) {
  const { c } = useTheme();
  const weekStart = useSettings((s) => s.weekStart);
  const initial = isValid(parseISO(value)) ? parseISO(value) : new Date();
  const [month, setMonth] = useState(startOfMonth(initial));
  const [shown, setShown] = useState(visible);
  if (visible !== shown) {
    setShown(visible);
    if (visible) setMonth(startOfMonth(initial));
  }
  const cells = useMemo(() => {
    const lead = (month.getDay() - weekStart + 7) % 7;
    const days = getDaysInMonth(month);
    const out: (Date | null)[] = Array.from({ length: lead }, () => null);
    for (let i = 0; i < days; i++) out.push(addDays(month, i));
    while (out.length % 7) out.push(null);
    return out;
  }, [month, weekStart]);
  const heads = Array.from({ length: 7 }, (_, i) => WEEKDAYS[(i + weekStart) % 7]!);
  const today = todayISO();
  return (
    <Sheet visible={visible} onClose={onClose} title="Pick a date">
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <PressableScale accessibilityLabel="Previous month" onPress={() => setMonth((m) => addMonths(m, -1))} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <ChevronLeft size={22} color={c.fg} />
        </PressableScale>
        <Text variant="heading" center style={{ flex: 1 }} accessibilityLiveRegion="polite">
          {format(month, 'MMMM yyyy')}
        </Text>
        <PressableScale accessibilityLabel="Next month" onPress={() => setMonth((m) => addMonths(m, 1))} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <ChevronRight size={22} color={c.fg} />
        </PressableScale>
      </View>
      <View style={{ flexDirection: 'row' }}>
        {heads.map((h) => (
          <Text key={h} variant="caption" tone="muted" center style={{ flex: 1 }}>
            {h}
          </Text>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {cells.map((d, i) => {
          if (!d) return <View key={`e${i}`} style={{ width: `${100 / 7}%`, aspectRatio: 1 }} />;
          const iso = format(d, 'yyyy-MM-dd');
          const on = iso === value;
          const isToday = iso === today;
          return (
            <View key={iso} style={{ width: `${100 / 7}%`, aspectRatio: 1, padding: 3 }}>
              <PressableScale
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={format(d, 'EEEE d MMMM yyyy')}
                onPress={() => onPick(iso)}
                scaleTo={0.9}
                style={{ flex: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.primary : 'transparent', borderWidth: isToday && !on ? 1.5 : 0, borderColor: c.primary }}
              >
                <Text variant={on || isToday ? 'bodyStrong' : 'body'} style={{ color: on ? c.primaryFg : c.fg }}>
                  {d.getDate()}
                </Text>
              </PressableScale>
            </View>
          );
        })}
      </View>
      <Button label="Today" kind="tonal" onPress={() => onPick(today)} />
    </Sheet>
  );
}

// ---------- Category ----------

export function CategoryPicker({ value, onChange, allowClear }: { value: string | undefined; onChange: (key: string | undefined) => void; allowClear?: boolean }) {
  const categories = useCategories();
  const [creating, setCreating] = useState(false);
  // Twenty chips fill the screen, so show the common ones (and the pick) until asked for more.
  const [all, setAll] = useState(false);
  const FEW = 7;
  const shown = all ? categories : categories.filter((cat, i) => i < FEW || cat.key === value);
  const hidden = categories.length - shown.length;
  return (
    <>
      <ChipRow label="Category">
        {shown.map((cat) => (
          <Chip
            key={cat.key}
            label={cat.label}
            role="radio"
            active={value === cat.key}
            onPress={() => onChange(allowClear && value === cat.key ? undefined : cat.key)}
            icon={(fg) => <CategoryIcon category={cat.key} size={15} color={fg} />}
          />
        ))}
        {hidden > 0 ? <Chip label={`${hidden} more`} onPress={() => setAll(true)} icon={(fg) => <ChevronDown size={15} color={fg} />} /> : null}
        {hidden > 0 ? null : <Chip label="New" onPress={() => setCreating(true)} icon={(fg) => <Plus size={15} color={fg} />} />}
      </ChipRow>
      <NewCategorySheet visible={creating} onClose={() => setCreating(false)} existing={categories.map((x) => x.label)} onCreated={onChange} />
    </>
  );
}

export function NewCategorySheet({ visible, onClose, existing, onCreated }: { visible: boolean; onClose: () => void; existing: string[]; onCreated?: (key: string) => void }) {
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const trimmed = label.trim();
  const duplicate = existing.some((l) => l.toLowerCase() === trimmed.toLowerCase());
  const valid = trimmed.length > 0 && !duplicate;
  const close = () => {
    setLabel('');
    onClose();
  };
  const create = async () => {
    if (!valid) return;
    setBusy(true);
    const cat = await addCustomCategory(trimmed);
    setBusy(false);
    onCreated?.(cat.key);
    toast(`Added “${cat.label}”`);
    close();
  };
  return (
    <Sheet visible={visible} onClose={close} title="New category" footer={<Button label="Create" onPress={() => void create()} disabled={!valid} busy={busy} size="lg" />}>
      <Text tone="muted">Your categories work everywhere: expenses, payments, filters and stats.</Text>
      <Field
        label="Name"
        value={label}
        onChangeText={(t) => setLabel(t.slice(0, MAX_CATEGORY_LABEL))}
        placeholder="Hammam"
        autoFocus
        maxLength={MAX_CATEGORY_LABEL}
        error={duplicate ? 'You already have a category with this name' : null}
        hint={`Up to ${MAX_CATEGORY_LABEL} characters`}
        onSubmitEditing={() => void create()}
        returnKeyType="done"
      />
    </Sheet>
  );
}
