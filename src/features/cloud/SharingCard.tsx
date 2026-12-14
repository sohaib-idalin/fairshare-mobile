import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { shareText } from '@/platform/shareText';
import { router, type Href } from 'expo-router';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { Cloud, Crown, Globe, HardDrive, Link2, LogOut, Share2, Users, type LucideIcon } from 'lucide-react-native';
import { Text } from '@/ui/Text';
import { Icon } from '@/ui/Icon';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { PickerSheet } from '@/ui/PickerSheet';
import { ConfirmDialog } from '@/ui/Dialog';
import { useToast } from '@/ui/Toast';
import { exactDate } from '@/lib/dates';
import type { Friend, Group, GroupMember } from '@/domain/types';
import { isCloudConfigured } from '@/cloud/config';
import { initAuth, signInWithGoogle, useAuth } from '@/cloud/auth';
import {
  createInvite,
  leaveGroup,
  makeFriendLocal,
  makeFriendPrivate,
  shareFriend,
  shareGroup,
  transferOwnership,
  unlinkFriend,
  type InviteLink,
} from '@/sync/tiers';
import { errorText } from './errors';
import { PublicLinkSheet } from './PublicLinkSheet';

type Confirm = { title: string; body: string; label: string; danger?: boolean; run: () => Promise<unknown> };

/** Where a friend's or group's data lives, and what can be done about it. */
function Shell({ icon, title, body, children, testID, flush }: { icon: LucideIcon; title: string; body: string; children?: ReactNode; testID?: string; flush?: boolean }) {
  return (
    <View className={flush ? 'rounded-lg border border-border bg-surface p-4' : 'mt-6 rounded-lg border border-border bg-surface p-4'} testID={testID}>
      <View className="flex-row items-start gap-3">
        <View className="h-9 w-9 items-center justify-center rounded-full bg-primary-soft">
          <Icon icon={icon} size={17} tone="primary" />
        </View>
        <View className="min-w-0 flex-1">
          <Text weight="semibold">{title}</Text>
          <Text variant="caption" tone="muted" className="mt-0.5">
            {body}
          </Text>
        </View>
      </View>
      {children ? <View className="mt-3 flex-row flex-wrap gap-2">{children}</View> : null}
    </View>
  );
}

/** Every cloud step asks first, and asks for sign-in when nobody is signed in. */
function useCloudAction() {
  const status = useAuth((s) => s.status);
  const toast = useToast();
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void initAuth();
  }, []);
  const ask = (c: Confirm) => {
    if (status !== 'signedIn') {
      setConfirm({
        title: 'Sign in with Google',
        body: 'This needs your Google account. Everything on this phone stays as it is.',
        label: 'Sign in',
        run: () => signInWithGoogle(),
      });
      return;
    }
    setConfirm(c);
  };
  const dialog = (
    <ConfirmDialog
      open={confirm !== null}
      title={confirm?.title ?? ''}
      body={confirm?.body}
      confirmLabel={confirm?.label ?? 'Confirm'}
      danger={confirm?.danger ?? false}
      onCancel={() => setConfirm(null)}
      onConfirm={() => {
        const c = confirm;
        setConfirm(null);
        if (!c) return;
        setBusy(true);
        c.run()
          .catch((e: unknown) => toast(errorText(e)))
          .finally(() => setBusy(false));
      }}
    />
  );
  return { ask, dialog, busy, toast };
}

export function FriendSharingCard({ friend }: { friend: Friend }) {
  const { ask, dialog, busy, toast } = useCloudAction();
  const [invite, setInvite] = useState<{ link: InviteLink | null } | null>(null);
  const [publicOpen, setPublicOpen] = useState(false);
  if (!isCloudConfigured()) return null;
  // Moving into the cloud can give a friend a new id (see sync/rekey.ts).
  const follow = (id: string) => {
    if (id !== friend.id) router.replace(`/friend/${id}` as Href);
  };
  const share = () =>
    ask({
      title: `Share with ${friend.name}?`,
      body: `You'll get a link to send ${friend.name}. Once they join, you both see and edit the same history, and it syncs to both accounts. A copy of your data is saved on this phone first.`,
      label: 'Share',
      run: async () => {
        const link = await shareFriend(friend.id);
        follow(link.id);
        setInvite({ link });
      },
    });

  let body: ReactNode;
  if (friend.tier === 'local') {
    body = (
      <Shell icon={HardDrive} title="On this phone only" body="Sync to your account to keep it safe and see it on your other devices." testID="sharing-local">
        <Button
          label="Sync to my account"
          icon={Cloud}
          size="sm"
          variant="secondary"
          loading={busy}
          testID="sharing-sync"
          onPress={() =>
            ask({
              title: `Sync ${friend.name} to your account?`,
              body: 'Their history is copied to your Google account and kept up to date on every device you sign in on. Only you can see it.',
              label: 'Sync',
              run: () =>
                makeFriendPrivate(friend.id).then((id) => {
                  follow(id);
                  toast('Syncing to your account');
                }),
            })
          }
        />
        <Button label={`Share with ${friend.name}`} icon={Users} size="sm" variant="secondary" disabled={busy} onPress={share} testID="sharing-share" />
      </Shell>
    );
  } else if (friend.tier === 'private') {
    body = (
      <Shell icon={Cloud} title="Synced to your account" body="Only you can see it, on any device you sign in on.">
        <Button label={`Share with ${friend.name}`} icon={Users} size="sm" variant="secondary" disabled={busy} onPress={share} />
        <Button
          label="Keep on this phone only"
          icon={HardDrive}
          size="sm"
          variant="ghost"
          disabled={busy}
          onPress={() =>
            ask({
              title: 'Keep on this phone only?',
              body: 'The copy in your account is removed. This phone keeps everything. Your other devices keep their own copy as local data.',
              label: 'Keep here only',
              run: () => makeFriendLocal(friend.id).then(() => toast('Now on this phone only')),
            })
          }
        />
      </Shell>
    );
  } else {
    const pending = friend.pairStatus === 'pending';
    const peer = friend.peerName || friend.name;
    const unlink = () =>
      ask({
        title: pending ? 'Stop sharing?' : `Unlink from ${peer}?`,
        body: pending
          ? 'The invite link stops working. Your history stays on this phone.'
          : "You both keep your own copy of the history, but changes won't reach each other any more.",
        label: pending ? 'Stop sharing' : 'Unlink',
        danger: true,
        run: () => unlinkFriend(friend.id).then(() => toast('Unlinked. Your copy stays here.')),
      });
    body = pending ? (
      <Shell icon={Link2} title={`Waiting for ${friend.name} to join`} body="Send them the invite link. It works once.">
        <Button label="Invite link" icon={Share2} size="sm" variant="secondary" onPress={() => setInvite({ link: null })} />
        <Button label="Stop sharing" size="sm" variant="ghost" disabled={busy} onPress={unlink} />
      </Shell>
    ) : friend.pairStatus === 'unlinked' ? (
      <Shell icon={HardDrive} title="No longer shared" body="This history is kept on this phone." />
    ) : (
      <Shell icon={Users} title={`Shared with ${peer}`} body="You both see and edit the same history.">
        <Button label="Public link" icon={Globe} size="sm" variant="ghost" onPress={() => setPublicOpen(true)} testID="sharing-public" />
        <Button label="Unlink" icon={LogOut} size="sm" variant="ghost" disabled={busy} onPress={unlink} />
      </Shell>
    );
  }

  return (
    <>
      {body}
      {dialog}
      {invite ? <InviteSheet kind="pair" refId={friend.id} title={`Invite ${friend.name}`} initial={invite.link} onClose={() => setInvite(null)} /> : null}
      {publicOpen ? <PublicLinkSheet kind="pair" refId={friend.id} title={friend.name} onClose={() => setPublicOpen(false)} /> : null}
    </>
  );
}

export function GroupSharingCard({ group, members }: { group: Group; members: GroupMember[] }) {
  const { ask, dialog, busy, toast } = useCloudAction();
  const myUid = useAuth((s) => s.user?.id);
  const [invite, setInvite] = useState<{ link: InviteLink | null } | null>(null);
  const [ownerOpen, setOwnerOpen] = useState(false);
  const [publicOpen, setPublicOpen] = useState(false);
  const ownerSheet = useRef<BottomSheetModal>(null);
  useEffect(() => {
    if (ownerOpen) ownerSheet.current?.present();
  }, [ownerOpen]);
  if (!isCloudConfigured()) return null;

  const active = members.filter((m) => !m.deletedAt);
  if (group.tier !== 'shared') {
    return (
      <View>
        <Shell flush icon={HardDrive} title="On this phone only" body="Share it so everyone can add and see expenses on their own phone." testID="sharing-local">
          <Button
            label="Share group"
            icon={Users}
            size="sm"
            variant="secondary"
            loading={busy}
            testID="sharing-share"
            onPress={() =>
              ask({
                title: `Share ${group.name}?`,
                body: 'You become its owner. Each person opens the invite link, signs in with Google and picks their own name, so everyone keeps their history. A copy of your data is saved on this phone first.',
                label: 'Share group',
                run: async () => {
                  const link = await shareGroup(group.id);
                  if (link.id !== group.id) router.replace(`/group/${link.id}` as Href);
                  setInvite({ link });
                },
              })
            }
          />
        </Shell>
        {dialog}
        {invite ? <InviteSheet kind="group" refId={group.id} title={`Invite to ${group.name}`} initial={invite.link} onClose={() => setInvite(null)} /> : null}
      </View>
    );
  }

  const joined = active.filter((m) => m.uid && !m.leftAt);
  const me = active.find((m) => m.uid && m.uid === myUid);
  const isOwner = me?.role === 'owner';
  const others = joined.filter((m) => m.id !== me?.id);
  const people = active.length === 1 ? 'person has' : 'people have';
  return (
    <View>
      <Shell flush icon={Users} title="Shared group" body={`${joined.length} of ${active.length} ${people} joined.${isOwner ? " You're the owner." : ''}`}>
        <Button label="Invite link" icon={Share2} size="sm" variant="secondary" onPress={() => setInvite({ link: null })} />
        <Button label="Public link" icon={Globe} size="sm" variant="ghost" onPress={() => setPublicOpen(true)} testID="sharing-public" />
        {isOwner && others.length > 0 ? <Button label="Change owner" icon={Crown} size="sm" variant="ghost" onPress={() => setOwnerOpen(true)} /> : null}
        {me ? (
          <Button
            label="Leave"
            icon={LogOut}
            size="sm"
            variant="ghost"
            disabled={busy}
            onPress={() => {
              if (isOwner && others.length > 0) return toast('Make someone else the owner first.');
              ask({
                title: `Leave ${group.name}?`,
                body: "You keep a copy of the group on this phone, but you won't see new expenses. Your balance must be settled first.",
                label: 'Leave group',
                danger: true,
                run: () => leaveGroup(group.id).then(() => toast('You left the group. Your copy stays here.')),
              });
            }}
          />
        ) : null}
      </Shell>
      <View className="mt-2 flex-row flex-wrap gap-1.5">
        {active.map((m) => {
          const on = !!m.uid && !m.leftAt;
          const note = m.role === 'owner' ? ', owner' : m.leftAt ? ', left' : m.uid ? '' : ', not joined';
          return (
            <View key={m.id} className={on ? 'rounded-full bg-primary-soft px-2.5 py-1' : 'rounded-full bg-muted px-2.5 py-1'}>
              <Text variant="caption" tone={on ? 'primary' : 'muted'}>
                {m.displayName}
                {note}
              </Text>
            </View>
          );
        })}
      </View>
      {dialog}
      {publicOpen ? <PublicLinkSheet kind="group" refId={group.id} title={group.name} onClose={() => setPublicOpen(false)} /> : null}
      {invite ? <InviteSheet kind="group" refId={group.id} title={`Invite to ${group.name}`} initial={invite.link} onClose={() => setInvite(null)} /> : null}
      {ownerOpen ? (
        <PickerSheet
          ref={ownerSheet}
          title="Who should own the group?"
          items={others.map((m) => ({ value: m.id, label: m.displayName, sub: 'Joined' }))}
          onPick={(id) =>
            void transferOwnership(group.id, id)
              .then(() => toast('Owner changed'))
              .catch((e: unknown) => toast(errorText(e)))
          }
          onDismiss={() => setOwnerOpen(false)}
        />
      ) : null}
    </View>
  );
}

/** The invite link, ready to send with the phone's share sheet. */
function InviteSheet({
  kind,
  refId,
  title,
  initial,
  onClose,
}: {
  kind: 'pair' | 'group';
  refId: string;
  title: string;
  initial: InviteLink | null;
  onClose: () => void;
}) {
  const sheet = useRef<BottomSheetModal>(null);
  const toast = useToast();
  const [link, setLink] = useState<InviteLink | null>(initial);
  const [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true);
    try {
      setLink(await createInvite(kind, refId));
    } catch (e) {
      toast(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const [first, setFirst] = useState(!initial);
  useEffect(() => {
    sheet.current?.present();
    if (!initial) {
      createInvite(kind, refId)
        .then(setLink, (e: unknown) => toast(errorText(e)))
        .finally(() => setFirst(false));
    }
    // Runs once, when the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Sheet ref={sheet} title={title} onDismiss={onClose}>
      <View className="gap-4 pb-2" testID="invite-sheet">
        <Text tone="muted">
          {kind === 'pair'
            ? 'Send this link. It works once, for one person, who signs in with Google to join.'
            : 'Send this link to the group. Each person signs in with Google and picks their name in the group.'}
        </Text>
        <View className="rounded-md bg-muted/60 px-3 py-3">
          <Text selectable numberOfLines={2} weight="medium">
            {link ? link.url : busy || first ? 'Making a link…' : 'No link yet'}
          </Text>
          {link ? (
            <Text variant="caption" tone="muted" className="mt-1">
              Works until {exactDate(link.expiresAt.slice(0, 10))}
            </Text>
          ) : null}
        </View>
        <Button
          label="Send link"
          icon={Share2}
          block
          disabled={!link}
          onPress={() => {
            if (!link) return;
            void shareText(link.url, { url: link.url, title }).then((r) => {
              if (r === 'copied') toast('Link copied');
            });
          }}
        />
        <Button label="Make a new link" variant="ghost" block loading={busy} onPress={() => void make()} />
      </View>
    </Sheet>
  );
}
