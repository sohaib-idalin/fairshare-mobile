import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { signInWithGoogle, useAuth } from '@/cloud/auth';
import { CloudError } from '@/cloud/client';
import { isCloudConfigured } from '@/cloud/config';
import type { Friend, Group, GroupMember } from '@/domain/types';
import { leaveGroup, makeFriendLocal, makeFriendPrivate, shareFriend, shareGroup, transferOwnership, unlinkFriend, type InviteLink } from '@/sync/tiers';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { confirm } from '@/ui/confirm';
import { Cloud, Crown, Globe, HardDrive, Link2, LogOut, QrCode as QrIcon, Users } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { Text as UIText } from '@/components/ui/text';
import { InviteSheet } from './InviteSheet';
import { PublicLinkSheet } from './PublicLinkSheet';

function errorText(e: unknown): string {
  if (e instanceof CloudError && e.code === 'FS_BALANCE') return 'Settle up first: your balance in this group isn’t zero.';
  return e instanceof Error ? e.message : 'Something went wrong. Try again.';
}

interface Ask {
  title: string;
  message: string;
  label: string;
  danger?: boolean;
  run: () => Promise<unknown>;
}

/** Asks first, and asks for a Google sign-in when the person isn't signed in. */
function useCloudAction() {
  const status = useAuth((s) => s.status);
  const [busy, setBusy] = useState(false);
  const ask = async (a: Ask) => {
    if (status !== 'signedIn') {
      const ok = await confirm({ title: 'Sign in with Google', message: 'This needs your Google account. Everything on this device stays as it is.', confirmLabel: 'Sign in' });
      if (ok) await signInWithGoogle().catch((e: unknown) => toast(errorText(e)));
      return;
    }
    const ok = await confirm({ title: a.title, message: a.message, confirmLabel: a.label, destructive: !!a.danger });
    if (!ok) return;
    setBusy(true);
    try {
      await a.run();
    } catch (e) {
      toast(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return { ask, busy };
}

function ShareCard({ icon, title, subtitle, children }: { icon: ReactNode; title: string; subtitle: string; children?: ReactNode }) {
  return (
    <View className="mb-4 rounded-lg border border-border/60 bg-surface p-4">
      <View className="flex-row items-start gap-3">
        <View className="h-9 w-9 items-center justify-center rounded-lg bg-primary-soft">{icon}</View>
        <View className="min-w-0 flex-1">
          <UIText className="text-[15px] font-semibold">{title}</UIText>
          <UIText className="mt-0.5 text-[13px] leading-[18px] text-muted-fg">{subtitle}</UIText>
        </View>
      </View>
      {children ? <View className="mt-3 flex-row flex-wrap gap-2">{children}</View> : null}
    </View>
  );
}

export function FriendSharingCard({ friend }: { friend: Friend }) {
  const { c } = useTheme();
  const { ask, busy } = useCloudAction();
  const [invite, setInvite] = useState<{ open: boolean; link: InviteLink | null }>({ open: false, link: null });
  if (!isCloudConfigured()) return null;
  // Moving back into the cloud can give a friend a new id (see sync/rekey.ts).
  const follow = (id: string) => {
    if (id !== friend.id) router.replace(`/friend/${id}`);
  };
  const share = () =>
    void ask({
      title: `Share with ${friend.name}?`,
      message: `You’ll get a link to send ${friend.name}. Once they join, you both see and edit the same history, and it syncs to both accounts. A copy of your data is saved on this device first.`,
      label: 'Share',
      run: async () => {
        const link = await shareFriend(friend.id);
        follow(link.id);
        setInvite({ open: true, link });
      },
    });

  let body: ReactNode;
  if (friend.tier === 'local') {
    body = (
      <ShareCard icon={<HardDrive size={18} color={c.primary} />} title="On this device only" subtitle="Sync to your account to keep it safe and use it on your other devices.">
        <Button
          label="Sync to my account"
          kind="tonal"
          size="sm"
          disabled={busy}
          icon={<Cloud size={16} color={c.primary} />}
          onPress={() =>
            void ask({
              title: `Sync ${friend.name} to your account?`,
              message: 'Their history is copied to your Google account and kept up to date on every device you sign in on. Only you can see it.',
              label: 'Sync',
              run: () =>
                makeFriendPrivate(friend.id).then((id) => {
                  follow(id);
                  toast('Syncing to your account');
                }),
            })
          }
        />
        {/* Quieter than the friend's own Add transaction button above it. */}
        <Button label={`Share with ${friend.name}`} kind="outline" size="sm" disabled={busy} icon={<Users size={16} color={c.fg} />} onPress={share} />
      </ShareCard>
    );
  } else if (friend.tier === 'private') {
    body = (
      <ShareCard icon={<Cloud size={18} color={c.primary} />} title="Synced to your account" subtitle="Only you can see it, on any device you sign in on.">
        <Button label={`Share with ${friend.name}`} size="sm" disabled={busy} icon={<Users size={16} color={c.primaryFg} />} onPress={share} />
        <Button
          label="Make local-only"
          kind="ghost"
          size="sm"
          disabled={busy}
          icon={<HardDrive size={16} color={c.primary} />}
          onPress={() =>
            void ask({
              title: 'Keep on this device only?',
              message: 'The copy in your account is removed. This device keeps everything. Your other devices will keep their own copy as local data.',
              label: 'Make local-only',
              run: () => makeFriendLocal(friend.id).then(() => toast('Now on this device only')),
            })
          }
        />
      </ShareCard>
    );
  } else {
    const pending = friend.pairStatus === 'pending';
    const peer = friend.peerName || friend.name;
    const unlink = () =>
      void ask({
        title: pending ? 'Stop sharing?' : `Unlink from ${peer}?`,
        message: pending ? 'The invite link stops working. Your history stays on this device.' : 'You both keep your own copy of the history, but changes won’t reach each other any more.',
        label: pending ? 'Stop sharing' : 'Unlink',
        danger: true,
        run: () => unlinkFriend(friend.id).then(() => toast('Unlinked. Your copy stays here.')),
      });
    body = pending ? (
      <ShareCard icon={<Link2 size={18} color={c.primary} />} title={`Waiting for ${friend.name} to join`} subtitle="Send them the invite link. It works once.">
        <Button label="Invite link" size="sm" icon={<QrIcon size={16} color={c.primaryFg} />} onPress={() => setInvite({ open: true, link: null })} />
        <Button label="Stop sharing" kind="ghost" size="sm" disabled={busy} onPress={unlink} />
      </ShareCard>
    ) : friend.pairStatus === 'unlinked' ? (
      <ShareCard icon={<HardDrive size={18} color={c.primary} />} title="No longer shared" subtitle="This history is kept on this device." />
    ) : (
      <ShareCard icon={<Users size={18} color={c.primary} />} title={`Shared with ${peer}`} subtitle="You both see and edit the same history.">
        <Button label="Unlink" kind="ghost" size="sm" disabled={busy} icon={<LogOut size={16} color={c.primary} />} onPress={unlink} />
      </ShareCard>
    );
  }

  return (
    <>
      {body}
      <InviteSheet visible={invite.open} onClose={() => setInvite({ open: false, link: null })} kind="pair" refId={friend.id} title={`Invite ${friend.name}`} initial={invite.link} />
    </>
  );
}

export function GroupSharingCard({ group, members }: { group: Group; members: GroupMember[] }) {
  const { c } = useTheme();
  const myUid = useAuth((s) => s.user?.id);
  const { ask, busy } = useCloudAction();
  const [invite, setInvite] = useState<{ open: boolean; link: InviteLink | null }>({ open: false, link: null });
  const [publicOpen, setPublicOpen] = useState(false);
  const [ownerOpen, setOwnerOpen] = useState(false);
  const [newOwner, setNewOwner] = useState('');
  if (!isCloudConfigured()) return null;

  const active = members.filter((m) => !m.deletedAt);
  const inviteSheet = <InviteSheet visible={invite.open} onClose={() => setInvite({ open: false, link: null })} kind="group" refId={group.id} title={`Invite to ${group.name}`} initial={invite.link} />;

  if (group.tier !== 'shared') {
    return (
      <>
        <ShareCard icon={<HardDrive size={18} color={c.primary} />} title="On this device only" subtitle="Share it so everyone can add and see expenses on their own phone.">
          <Button
            label="Share group"
            size="sm"
            disabled={busy}
            icon={<Users size={16} color={c.primaryFg} />}
            onPress={() =>
              void ask({
                title: `Share ${group.name}?`,
                message: 'You become its owner. Each person opens the invite link, signs in with Google and picks their own name, so everyone keeps their history. A copy of your data is saved on this device first.',
                label: 'Share group',
                run: async () => {
                  const link = await shareGroup(group.id);
                  if (link.id !== group.id) router.replace(`/group/${link.id}`);
                  setInvite({ open: true, link });
                },
              })
            }
          />
        </ShareCard>
        {inviteSheet}
      </>
    );
  }

  const joined = active.filter((m) => m.uid && !m.leftAt);
  const me = active.find((m) => m.uid && m.uid === myUid);
  const isOwner = me?.role === 'owner';
  const others = joined.filter((m) => m.id !== me?.id);
  const ownerBlocksLeave = isOwner && others.length > 0;
  return (
    <>
      <ShareCard
        icon={<Users size={18} color={c.primary} />}
        title="Shared group"
        subtitle={`${joined.length} of ${active.length} ${active.length === 1 ? 'person has' : 'people have'} joined${isOwner ? '. You’re the owner.' : '.'}`}
      >
        <Button label="Invite link" size="sm" icon={<QrIcon size={16} color={c.primaryFg} />} onPress={() => setInvite({ open: true, link: null })} />
        <Button label="Public link" kind="tonal" size="sm" icon={<Globe size={16} color={c.primary} />} onPress={() => setPublicOpen(true)} />
        {isOwner && others.length > 0 ? <Button label="Change owner" kind="ghost" size="sm" icon={<Crown size={16} color={c.primary} />} onPress={() => setOwnerOpen(true)} /> : null}
        {me ? (
          <Button
            label="Leave"
            kind="ghost"
            size="sm"
            disabled={busy || ownerBlocksLeave}
            {...(ownerBlocksLeave ? { accessibilityHint: 'Make someone else the owner first' } : {})}
            icon={<LogOut size={16} color={c.primary} />}
            onPress={() =>
              void ask({
                title: `Leave ${group.name}?`,
                message: 'You keep a copy of the group on this device, but you won’t see new expenses. Your balance must be settled first.',
                label: 'Leave group',
                danger: true,
                run: () => leaveGroup(group.id).then(() => toast('You left the group. Your copy stays here.')),
              })
            }
          />
        ) : null}
      </ShareCard>
      {ownerBlocksLeave ? (
        <Text variant="caption" tone="muted">
          To leave, make someone else the owner first.
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {active.map((m) => {
          const on = !!m.uid && !m.leftAt;
          return (
            <View key={m.id} style={{ borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: on ? c.primarySoft : c.muted }}>
              <Text variant="caption" style={{ color: on ? c.primary : c.mutedFg }}>
                {m.displayName}
                {m.role === 'owner' ? ' · owner' : m.leftAt ? ' · left' : m.uid ? '' : ' · not joined'}
              </Text>
            </View>
          );
        })}
      </View>
      {inviteSheet}
      <PublicLinkSheet visible={publicOpen} onClose={() => setPublicOpen(false)} kind="group" refId={group.id} />
      <Sheet
        visible={ownerOpen}
        onClose={() => setOwnerOpen(false)}
        title="Change owner"
        footer={
          <Button
            label="Make owner"
            size="lg"
            disabled={!newOwner}
            onPress={async () => {
              try {
                await transferOwnership(group.id, newOwner);
                toast('Owner changed');
                setOwnerOpen(false);
              } catch (e) {
                toast(errorText(e));
              }
            }}
          />
        }
      >
        <Text tone="muted">Only people who joined can own the group. You stay a member.</Text>
        {others.map((m) => (
          <PressableScale
            key={m.id}
            onPress={() => setNewOwner(m.id)}
            accessibilityRole="radio"
            accessibilityState={{ selected: newOwner === m.id }}
            style={{ padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: newOwner === m.id ? c.primary : c.border, backgroundColor: newOwner === m.id ? c.primarySoft : 'transparent' }}
          >
            <Text>{m.displayName}</Text>
          </PressableScale>
        ))}
      </Sheet>
    </>
  );
}
