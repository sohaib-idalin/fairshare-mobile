import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { isCloudConfigured } from '@/cloud/config';
import { fetchPublicView, type PublicView } from '@/cloud/publicLinks';
import { StandalonePage } from '@/features/cloud/StandalonePage';
import { humaneDate, relativeTime } from '@/shared/lib/dates';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { ArrowRight } from '@/ui/Icon';
import { Amount } from '@/ui/Money';
import { Text } from '@/ui/Text';

const PAGE = 30;

/** `/s/{token}`: the read-only page a public link opens. No account needed. */
export default function PublicViewPage() {
  const { token: raw } = useLocalSearchParams<{ token: string }>();
  const token = String(raw ?? '');
  const { c } = useTheme();
  const [view, setView] = useState<PublicView | null | undefined>(isCloudConfigured() ? undefined : null);
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    if (!isCloudConfigured()) return;
    let alive = true;
    fetchPublicView(token)
      .then((v) => alive && setView(v))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [token]);

  const footer = 'Shared via FairShare. Track your own shared expenses with FairShare.';
  const openApp = <Button label="Open FairShare" kind="ghost" onPress={() => router.replace('/')} />;

  if (failed) {
    return (
      <StandalonePage title="Couldn’t load this page" footer={footer}>
        <Text tone="muted">Check your connection and try again.</Text>
        {openApp}
      </StandalonePage>
    );
  }
  if (view === undefined) {
    return (
      <StandalonePage footer={footer}>
        <View style={{ paddingVertical: space.xl, alignItems: 'center' }}>
          <ActivityIndicator color={c.primary} size="large" />
        </View>
      </StandalonePage>
    );
  }
  if (view === null || view.payload?.v !== 1) {
    return (
      <StandalonePage title="This link isn’t available" footer={footer}>
        <Text tone="muted">It may have been turned off by the person who shared it, or the address may be incomplete.</Text>
        {openApp}
      </StandalonePage>
    );
  }

  const s = view.payload;
  const heading = (text: string) => (
    <Text variant="bodyStrong" accessibilityRole="header" style={{ marginTop: space.sm }}>
      {text}
    </Text>
  );
  return (
    <StandalonePage title={`${s.emoji ? `${s.emoji} ` : ''}${s.title}`} footer={footer}>
      <Text variant="caption" tone="muted">
        Read-only · updated {relativeTime(new Date(view.updated_at).getTime())}
      </Text>

      {heading('Balances')}
      {s.balances.length === 0 ? (
        <Text>Everyone is settled up.</Text>
      ) : (
        s.balances.map((b) => (
          <View key={b.currency} style={{ gap: 6 }}>
            {b.rows.map((r) => (
              <View key={r.name} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                <Avatar name={r.name} size={28} />
                <Text numberOfLines={1} style={{ flex: 1 }}>
                  {r.name}
                </Text>
                <Text variant="caption" tone="muted">
                  {r.net > 0 ? 'is owed' : 'owes'}
                </Text>
                <Amount minor={r.net} currency={b.currency} signed />
              </View>
            ))}
          </View>
        ))
      )}

      {s.settle.length > 0 ? (
        <>
          {heading('To settle up')}
          {s.settle.map((t, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text numberOfLines={1}>{t.from}</Text>
              <ArrowRight size={14} color={c.mutedFg} />
              <Text numberOfLines={1} style={{ flex: 1 }}>
                {t.to}
              </Text>
              <Amount minor={t.amount} currency={t.currency} />
            </View>
          ))}
        </>
      ) : null}

      {heading('History')}
      {s.history.length === 0 ? (
        <Text tone="muted">Nothing yet.</Text>
      ) : (
        s.history.slice(0, shown).map((h, i) => (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, paddingVertical: 8, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.border }}>
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong" numberOfLines={1}>
                {h.title}
              </Text>
              <Text variant="caption" tone="muted">
                {humaneDate(h.date)} · paid by {h.paidBy}
              </Text>
              {h.note ? (
                <Text variant="caption" tone="muted">
                  {h.note}
                </Text>
              ) : null}
            </View>
            <Amount minor={h.amount} currency={h.currency} />
          </View>
        ))
      )}
      {shown < s.history.length ? <Button label="Show more" kind="ghost" onPress={() => setShown((n) => n + PAGE)} /> : null}
      {s.truncated && shown >= s.history.length ? (
        <Text variant="caption" tone="muted" center>
          Older history isn’t shown.
        </Text>
      ) : null}
    </StandalonePage>
  );
}
