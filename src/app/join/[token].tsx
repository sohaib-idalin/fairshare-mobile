import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { UserPlus } from 'lucide-react-native';
import { TopBar } from '@/ui/TopBar';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { TextField } from '@/ui/TextField';
import { SearchField } from '@/ui/SearchField';
import { Pressable } from '@/ui/Pressable';
import { useTheme } from '@/ui/theme/ThemeProvider';
import { useSettings } from '@/features/settings/store';
import { initAuth, signInWithGoogle, useAuth } from '@/cloud/auth';
import { CloudError } from '@/cloud/client';
import { isCloudConfigured } from '@/cloud/config';
import { useSync } from '@/sync/status';
import { acceptPairInvite, claimGroupSeat, joinGroupAsNew, previewInvite, type InvitePreview } from '@/sync/tiers';

const STATE_TEXT: Record<string, string> = {
  revoked: 'This invite link was turned off',
  expired: 'This invite link has expired',
  used: 'This invite link was already used',
  invalid: "This invite link isn't valid",
  offline: "You're offline",
};

/** fairshare://join/{token}, or a pasted link: join a shared friend or group. */
export default function JoinScreen() {
  const { token = '' } = useLocalSearchParams<{ token: string }>();
  const auth = useAuth();
  const otherAccount = useSync((s) => s.otherAccount);
  const myName = useSettings((s) => s.displayName);
  const { c } = useTheme();
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [asNew, setAsNew] = useState(false);
  const shownName = name ?? (myName && myName !== 'You' ? myName : (auth.user?.name ?? ''));

  useEffect(() => {
    void initAuth();
  }, []);

  useEffect(() => {
    if (!isCloudConfigured() || auth.status === 'loading') return;
    let alive = true;
    previewInvite(token)
      .then((p) => {
        if (alive) setPreview(p);
      })
      .catch((e: unknown) => {
        if (alive) setProblem(e instanceof CloudError && e.code === 'NETWORK' ? 'offline' : 'invalid');
      });
    return () => {
      alive = false;
    };
  }, [token, auth.status, auth.user?.id]);

  // Already in it? The link just opens it.
  useEffect(() => {
    if (!preview || auth.status !== 'signedIn') return;
    if (preview.kind === 'group' && preview.already_member && preview.group_id) router.replace(`/group/${preview.group_id}` as Href);
    if (preview.kind === 'pair' && preview.state === 'used_by_you' && preview.pair_id) router.replace(`/friend/${preview.pair_id}` as Href);
  }, [preview, auth.status]);

  const seats = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (preview?.seats ?? []).filter((s) => !s.claimed && (!q || s.display_name.toLowerCase().includes(q)));
  }, [preview, query]);

  const run = async (fn: () => Promise<string>, to: (id: string) => string) => {
    setBusy(true);
    setActionError(null);
    try {
      const id = await fn();
      router.replace(to(id) as Href);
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

  const inviter = preview?.inviter_name || 'the person who sent it';
  const state = problem ?? (preview && preview.state !== 'ok' && preview.state !== 'used_by_you' ? preview.state : null);

  if (!isCloudConfigured()) {
    return <Page title="Invites aren't available here"><Body>This copy of FairShare runs on this phone only, so it can&apos;t open invite links.</Body></Page>;
  }
  if (state) {
    return (
      <Page title={STATE_TEXT[state] ?? STATE_TEXT.invalid!}>
        <Body>{state === 'offline' ? 'Connect to the internet and open the link again.' : `Ask ${inviter} for a new link.`}</Body>
      </Page>
    );
  }
  if (!preview || auth.status === 'loading') {
    return (
      <View className="flex-1 bg-bg">
        <TopBar back title="Invite" />
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={c('primary')} />
        </View>
      </View>
    );
  }

  const isPair = preview.kind === 'pair';
  const heading = isPair ? `${inviter} wants to share balances with you` : `${inviter} invited you to ${preview.emoji ? `${preview.emoji} ` : ''}${preview.title}`;

  if (auth.status !== 'signedIn') {
    return (
      <Page title={heading}>
        <Body>
          {isPair
            ? "You'll both see and edit the same history, and it syncs to your Google account. Nothing else on this phone is shared."
            : `${preview.member_count ?? 0} ${preview.member_count === 1 ? 'member' : 'members'}. You'll see and edit this group's expenses with everyone in it. Nothing else on this phone is shared.`}
        </Body>
        <Button className="mt-6" block size="lg" label="Sign in with Google to join" onPress={() => void signInWithGoogle().catch((e: unknown) => setActionError(e instanceof Error ? e.message : 'Sign-in failed. Try again.'))} />
        {actionError ? <ErrorLine text={actionError} /> : null}
      </Page>
    );
  }
  if (otherAccount) {
    return (
      <Page title="This phone uses another account">
        <Body>This phone has data synced with a different Google account. Sort that out under Account and sync, then open the link again.</Body>
        <Button className="mt-5" block label="Open Account and sync" onPress={() => router.replace('/account' as Href)} />
      </Page>
    );
  }
  if (isPair) {
    if (preview.is_sharer) {
      return (
        <Page title="This is your own invite link">
          <Body>Send it to the friend you want to share balances with.</Body>
          <Button className="mt-5" block variant="secondary" label={`Open ${preview.title || 'this friend'}`} onPress={() => router.replace(`/friend/${preview.pair_id}` as Href)} />
        </Page>
      );
    }
    return (
      <Page title={`Link with ${inviter}?`}>
        <Body>They&apos;ll see you under the name below. Your history with them syncs to this phone.</Body>
        <TextField className="mt-4" label="Your name" value={shownName} maxLength={60} onChangeText={setName} />
        {actionError ? <ErrorLine text={actionError} /> : null}
        <Button
          className="mt-5"
          block
          size="lg"
          label={`Link with ${inviter}`}
          loading={busy}
          disabled={!shownName.trim()}
          onPress={() => {
            useSettings.getState().set({ displayName: shownName.trim() });
            void run(() => acceptPairInvite(token), (id) => `/friend/${id}`);
          }}
        />
      </Page>
    );
  }

  const groupId = preview.group_id ?? '';
  return (
    <Page title={heading}>
      {!asNew ? (
        <>
          <Body>Which one is you? Picking yourself keeps all your history in the group.</Body>
          {(preview.seats?.length ?? 0) > 6 ? (
            <View className="mt-4">
              <SearchField value={query} onChange={setQuery} placeholder="Search names" />
            </View>
          ) : null}
          <View className="mt-4 gap-2">
            {seats.map((s) => (
              <Pressable
                key={s.member_id}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={`This is me: ${s.display_name}`}
                onPress={() => void run(() => claimGroupSeat(token, s.member_id, groupId), (id) => `/group/${id}`)}
                className="flex-row items-center gap-3 rounded-lg border border-border bg-surface p-3"
              >
                <Avatar name={s.display_name} size={36} />
                <View className="min-w-0 flex-1">
                  <Text weight="semibold">This is me: {s.display_name}</Text>
                  <Text variant="caption" tone="muted">
                    {s.expense_count === 0 ? 'No expenses yet' : `In ${s.expense_count} ${s.expense_count === 1 ? 'expense' : 'expenses'}`}
                  </Text>
                </View>
              </Pressable>
            ))}
            {seats.length === 0 ? (
              <Text tone="muted">{query ? 'No one by that name.' : 'Everyone listed has joined already.'}</Text>
            ) : null}
          </View>
          {actionError ? <ErrorLine text={actionError} /> : null}
          <Button className="mt-4" block variant="ghost" icon={UserPlus} label="I'm not on this list" onPress={() => setAsNew(true)} />
        </>
      ) : (
        <>
          <Body>You&apos;ll join as a new member with no history yet.</Body>
          <TextField className="mt-4" label="Your name" value={shownName} maxLength={60} onChangeText={setName} />
          {actionError ? <ErrorLine text={actionError} /> : null}
          <Button
            className="mt-5"
            block
            size="lg"
            label={`Join as ${shownName.trim() || 'a new member'}`}
            loading={busy}
            disabled={!shownName.trim()}
            onPress={() => void run(() => joinGroupAsNew(token, shownName.trim(), groupId), (id) => `/group/${id}`)}
          />
          <Button className="mt-2" block variant="ghost" label="Back to the list" onPress={() => setAsNew(false)} />
        </>
      )}
    </Page>
  );
}

/** A plain page: a heading, then text and controls. */
function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="flex-1 bg-bg" testID="join-screen">
      <TopBar back title="Invite" />
      <Screen className="px-5 pt-4" bottomSpace={32} followFocus>
        <Text variant="headline" weight="bold">
          {title}
        </Text>
        {children}
      </Screen>
    </View>
  );
}

function Body({ children }: { children: ReactNode }) {
  return (
    <Text tone="muted" className="mt-2">
      {children}
    </Text>
  );
}

function ErrorLine({ text }: { text: string }) {
  return (
    <Text variant="caption" tone="debt" className="mt-3">
      {text}
    </Text>
  );
}
