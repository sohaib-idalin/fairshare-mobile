import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { signInWithGoogle, useAuth } from '@/cloud/auth';
import { CloudError } from '@/cloud/client';
import { isCloudConfigured } from '@/cloud/config';
import { StandalonePage } from '@/features/cloud/StandalonePage';
import { useSettings } from '@/state/settings';
import { useSync } from '@/sync/controller';
import { acceptPairInvite, claimGroupSeat, joinGroupAsNew, previewInvite, type InvitePreview } from '@/sync/tiers';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { UserPlus } from '@/ui/Icon';
import { SearchBox } from '@/ui/Pickers';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';

const STATE_TEXT: Record<string, string> = {
  revoked: 'This invite link was turned off.',
  expired: 'This invite link has expired.',
  used: 'This invite link was already used.',
  invalid: 'This invite link isn’t valid.',
  self: 'This is your own invite link. Send it to the person you want to share with.',
};

/** `/join/{token}`: the page an invite link or QR code opens (spec: Join page). */
export default function JoinPage() {
  const { token: raw } = useLocalSearchParams<{ token: string }>();
  const token = String(raw ?? '');
  const { c } = useTheme();
  const status = useAuth((s) => s.status);
  const user = useAuth((s) => s.user);
  const otherAccount = useSync((s) => s.otherAccount);
  const myName = useSettings((s) => s.displayName);
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [asNew, setAsNew] = useState(false);
  const shownName = name ?? (myName && myName !== 'You' ? myName : (user?.name ?? ''));

  useEffect(() => {
    if (!isCloudConfigured() || status === 'loading') return;
    let alive = true;
    previewInvite(token)
      .then((p) => alive && setPreview(p))
      .catch((e: unknown) => {
        if (!alive) return;
        const code = e instanceof CloudError ? e.code : '';
        setProblem(code === 'NETWORK' ? 'offline' : 'invalid');
      });
    return () => {
      alive = false;
    };
  }, [token, status, user?.id]);

  // Already in it? The link just opens it.
  useEffect(() => {
    if (!preview || status !== 'signedIn') return;
    if (preview.kind === 'group' && preview.already_member && preview.group_id) router.replace(`/group/${preview.group_id}`);
    if (preview.kind === 'pair' && preview.state === 'used_by_you' && preview.pair_id) router.replace(`/friend/${preview.pair_id}`);
  }, [preview, status]);

  const seats = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (preview?.seats ?? []).filter((s) => !s.claimed && (!q || s.display_name.toLowerCase().includes(q)));
  }, [preview, query]);

  const run = async (fn: () => Promise<string>, to: (id: string) => string) => {
    setBusy(true);
    setActionError(null);
    try {
      const id = await fn();
      router.replace(to(id) as '/');
    } catch (e) {
      const err = e instanceof CloudError ? e : null;
      if (err?.code === 'FS_SEAT_TAKEN') {
        setActionError('Someone already joined as that person. Pick another, or ask the owner.');
        setPreview(await previewInvite(token).catch(() => preview));
      } else if (err && /^FS_INVITE_/.test(err.code)) {
        setProblem(err.code.replace('FS_INVITE_', '').toLowerCase());
      } else {
        setActionError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  const openApp = <Button label="Open FairShare" kind="tonal" onPress={() => router.replace('/')} />;

  if (!isCloudConfigured()) {
    return (
      <StandalonePage title="Invites aren’t available here">
        <Text tone="muted">This copy of FairShare runs on this device only, so it can’t open invite links.</Text>
        {openApp}
      </StandalonePage>
    );
  }
  if (problem === 'offline') {
    return (
      <StandalonePage title="You’re offline">
        <Text tone="muted">Connect to the internet to open this invite.</Text>
        <Button label="Try again" onPress={() => setProblem(null)} />
      </StandalonePage>
    );
  }
  const inviter = preview?.inviter_name || 'the person who sent it';
  const state = problem ?? (preview && preview.state !== 'ok' && preview.state !== 'used_by_you' ? preview.state : null);
  if (state) {
    return (
      <StandalonePage title={STATE_TEXT[state] ?? STATE_TEXT.invalid}>
        <Text tone="muted">Ask {inviter} for a new link.</Text>
        {openApp}
      </StandalonePage>
    );
  }
  if (!preview || status === 'loading') {
    return (
      <StandalonePage>
        <View style={{ paddingVertical: space.xl, alignItems: 'center' }}>
          <ActivityIndicator color={c.primary} size="large" />
        </View>
      </StandalonePage>
    );
  }

  const isPair = preview.kind === 'pair';
  const heading = isPair ? `${inviter} wants to share balances with you` : `${inviter} invited you to ${preview.emoji ? `${preview.emoji} ` : ''}${preview.title}`;

  if (status !== 'signedIn') {
    return (
      <StandalonePage title={heading} footer="Joining syncs this ledger to your Google account. Nothing else on your device is shared.">
        {!isPair && preview.member_count != null ? (
          <Text tone="muted">
            {preview.member_count} {preview.member_count === 1 ? 'member' : 'members'}
          </Text>
        ) : null}
        <Text tone="muted">
          {isPair ? 'You’ll both see and edit the same history with each other, and it syncs to your account.' : 'You’ll see and edit this group’s expenses with everyone in it, and it syncs to your account.'}
        </Text>
        <Button
          label="Sign in with Google to join"
          size="lg"
          onPress={() => void signInWithGoogle(`/join/${token}`).catch((e: unknown) => toast(e instanceof Error ? e.message : 'Sign-in failed. Try again.'))}
        />
      </StandalonePage>
    );
  }

  if (otherAccount) {
    return (
      <StandalonePage title="This device uses another account">
        <Text tone="muted">This device has data synced with a different Google account. Sort that out in Settings, then open the link again.</Text>
        <Button label="Open Settings" onPress={() => router.replace('/settings')} />
      </StandalonePage>
    );
  }

  const errorLine = actionError ? <Text tone="debt">{actionError}</Text> : null;

  if (isPair) {
    if (preview.is_sharer) {
      return (
        <StandalonePage title="This is your own invite link">
          <Text tone="muted">Send it to the friend you want to share balances with.</Text>
          <Button label={`Open ${preview.title || 'this friend'}`} kind="tonal" onPress={() => router.replace(`/friend/${preview.pair_id ?? ''}`)} />
        </StandalonePage>
      );
    }
    return (
      <StandalonePage title={`Link with ${inviter}?`}>
        <Text tone="muted">They’ll see you under the name below. Your history with them syncs down to this device.</Text>
        <Field label="Your name" value={shownName} maxLength={60} onChangeText={setName} />
        {errorLine}
        <Button
          label={`Link with ${inviter}`}
          size="lg"
          busy={busy}
          disabled={!shownName.trim()}
          onPress={() => {
            useSettings.getState().set({ displayName: shownName.trim() });
            void run(() => acceptPairInvite(token), (id) => `/friend/${id}`);
          }}
        />
      </StandalonePage>
    );
  }

  const groupId = preview.group_id ?? '';
  return (
    <StandalonePage title={heading}>
      {!asNew ? (
        <>
          <Text tone="muted">Which one is you? Picking yourself keeps all your history in the group.</Text>
          {(preview.seats?.length ?? 0) > 6 ? <SearchBox value={query} onChangeText={setQuery} placeholder="Search names" /> : null}
          <View style={{ gap: space.sm }}>
            {seats.map((s) => (
              <PressableScale
                key={s.member_id}
                disabled={busy}
                onPress={() => void run(() => claimGroupSeat(token, s.member_id, groupId), (id) => `/group/${id}`)}
                accessibilityRole="button"
                accessibilityLabel={`This is me: ${s.display_name}`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, opacity: busy ? 0.5 : 1 }}
              >
                <Avatar name={s.display_name} size={36} />
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong">This is me: {s.display_name}</Text>
                  <Text variant="caption" tone="muted">
                    {s.expense_count === 0 ? 'No expenses yet' : `In ${s.expense_count} ${s.expense_count === 1 ? 'expense' : 'expenses'}`}
                  </Text>
                </View>
              </PressableScale>
            ))}
            {seats.length === 0 ? <Text tone="muted">{query ? 'No one by that name.' : 'Everyone listed has joined already.'}</Text> : null}
          </View>
          {errorLine}
          <Button label="I’m not on this list" kind="ghost" icon={<UserPlus size={18} color={c.primary} />} onPress={() => setAsNew(true)} />
        </>
      ) : (
        <>
          <Text tone="muted">You’ll join as a new member with no history yet.</Text>
          <Field label="Your name" value={shownName} maxLength={60} onChangeText={setName} />
          {errorLine}
          <Button
            label={`Join as ${shownName.trim() || 'a new member'}`}
            size="lg"
            busy={busy}
            disabled={!shownName.trim()}
            onPress={() => void run(() => joinGroupAsNew(token, shownName.trim(), groupId), (id) => `/group/${id}`)}
          />
          <Button label="Back to the list" kind="ghost" onPress={() => setAsNew(false)} />
        </>
      )}
    </StandalonePage>
  );
}
