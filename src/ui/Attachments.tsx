import { useState } from 'react';
import { Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { File } from 'expo-file-system';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getAttachment, listAttachments, MAX_ATTACHMENTS, MAX_FILE_BYTES, type PendingAttachment } from '@/data/attachments';
import { useLiveQuery } from '@/data/useData';
import type { AttachmentOwner } from '@/domain/types';
import { pickAttachments, type PickSource } from '@/platform/files';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { ActionSheet } from './ActionSheet';
import { Camera, FileText, Image as ImageIcon, Paperclip, Plus, X } from './Icon';
import { PressableScale } from './PressableScale';
import { Text } from './Text';
import { toast } from './Toast';

const isImage = (mime: string) => mime.startsWith('image/');

function Thumb({ item, onOpen, onRemove }: { item: PendingAttachment; onOpen: () => void; onRemove?: () => void }) {
  const { c } = useTheme();
  return (
    <View style={{ width: 72, height: 72 }}>
      <PressableScale accessibilityLabel={`Open ${item.name}`} onPress={onOpen} style={{ flex: 1, borderRadius: radius.md, overflow: 'hidden', backgroundColor: c.muted, alignItems: 'center', justifyContent: 'center' }}>
        {isImage(item.mime) ? <Image source={{ uri: item.uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : <FileText size={26} color={c.mutedFg} />}
      </PressableScale>
      {onRemove ? (
        <PressableScale
          accessibilityLabel={`Remove ${item.name}`}
          onPress={onRemove}
          hitSlop={8}
          style={{ position: 'absolute', top: -6, right: -6, width: 24, height: 24, borderRadius: 12, backgroundColor: c.fg, alignItems: 'center', justifyContent: 'center' }}
        >
          <X size={14} color={c.bg} strokeWidth={3} />
        </PressableScale>
      ) : null}
    </View>
  );
}

/** Receipts on a form: add from the camera, photos or files, remove, open. */
export function AttachmentEditor({ value, onChange, label = 'Receipts' }: { value: PendingAttachment[]; onChange: (next: PendingAttachment[]) => void; label?: string }) {
  const { c } = useTheme();
  const [choosing, setChoosing] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null);

  const add = async (source: PickSource) => {
    try {
      const picked = await pickAttachments(source, MAX_ATTACHMENTS - value.length);
      const ok = picked.filter((p) => p.size <= MAX_FILE_BYTES);
      if (ok.length < picked.length) toast('Some files were over 5 MB and were left out');
      if (ok.length) onChange([...value, ...ok]);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Couldn’t add that file');
    }
  };

  return (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Paperclip size={15} color={c.mutedFg} />
        <Text variant="label" tone="muted" style={{ flex: 1 }}>
          {label}
        </Text>
        <Text variant="caption" tone="muted">
          {value.length}/{MAX_ATTACHMENTS}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md, paddingTop: 6 }}>
        {value.map((item, i) => (
          <Thumb key={item.id} item={item} onOpen={() => setViewing(i)} onRemove={() => onChange(value.filter((x) => x.id !== item.id))} />
        ))}
        {value.length < MAX_ATTACHMENTS ? (
          <PressableScale
            accessibilityLabel={`Add ${label.toLowerCase()}`}
            onPress={() => setChoosing(true)}
            style={{ width: 72, height: 72, borderRadius: radius.md, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.border, alignItems: 'center', justifyContent: 'center', gap: 2 }}
          >
            <Plus size={20} color={c.mutedFg} />
            <Text variant="caption" tone="muted">
              Attach
            </Text>
          </PressableScale>
        ) : null}
      </View>
      <ActionSheet
        visible={choosing}
        onClose={() => setChoosing(false)}
        title={`Add ${label.toLowerCase()}`}
        actions={[
          ...(Platform.OS === 'web' ? [] : [{ label: 'Take a photo', icon: (col: string) => <Camera size={18} color={col} />, onPress: () => void add('camera') }]),
          { label: 'Choose from photos', icon: (col) => <ImageIcon size={18} color={col} />, onPress: () => void add('library') },
          { label: 'Choose a file', hint: 'Pictures or PDFs, up to 5 MB each', icon: (col) => <FileText size={18} color={col} />, onPress: () => void add('file') },
        ]}
      />
      <Viewer items={value} index={viewing} onClose={() => setViewing(null)} />
    </View>
  );
}

/** Read-only receipts of a saved expense or payment. Shows nothing when there are none. */
export function AttachmentGallery({ ownerType, ownerId }: { ownerType: AttachmentOwner; ownerId: string }) {
  const { c } = useTheme();
  const [viewing, setViewing] = useState<number | null>(null);
  const items = useLiveQuery(async () => {
    const metas = await listAttachments(ownerType, ownerId);
    const out: PendingAttachment[] = [];
    for (const m of metas) {
      const full = await getAttachment(m.id);
      if (full) out.push({ ...m, uri: full.uri, persisted: true });
    }
    return out;
  }, [ownerType, ownerId]);
  if (!items || items.length === 0) return null;
  return (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Paperclip size={15} color={c.mutedFg} />
        <Text variant="label" tone="muted">
          Receipts
        </Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
        {items.map((item, i) => (
          <Thumb key={item.id} item={item} onOpen={() => setViewing(i)} />
        ))}
      </View>
      <Viewer items={items} index={viewing} onClose={() => setViewing(null)} />
    </View>
  );
}

async function openDocument(item: PendingAttachment) {
  if (Platform.OS === 'web') {
    const w = globalThis.open?.();
    if (w) w.document.write(`<iframe src="${item.uri}" style="border:0;width:100%;height:100%"></iframe>`);
    return;
  }
  try {
    const f = new File(item.uri);
    if (await f.canPreview()) return void (await f.preview());
  } catch {
    /* fall through */
  }
  void Linking.openURL(item.uri).catch(() => toast('No app here can open this file'));
}

/** Full-screen pictures you can swipe between; PDFs open in the phone's viewer. */
function Viewer({ items, index, onClose }: { items: PendingAttachment[]; index: number | null; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  if (index === null || !items[index]) return null;
  const current = items[index];
  if (!isImage(current.mime)) {
    void openDocument(current);
    onClose();
    return null;
  }
  const images = items.filter((i) => isImage(i.mime));
  const start = Math.max(0, images.findIndex((i) => i.id === current.id));
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.94)' }}>
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} contentOffset={{ x: start * width, y: 0 }}>
          {images.map((img) => (
            <Pressable key={img.id} onPress={onClose} accessibilityLabel={`${img.name}. Tap to close`} style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
              <Image source={{ uri: img.uri }} style={{ width, height: height * 0.8 }} contentFit="contain" />
            </Pressable>
          ))}
        </ScrollView>
        <PressableScale
          accessibilityLabel="Close"
          onPress={onClose}
          style={{ position: 'absolute', top: insets.top + 8, right: 16, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}
        >
          <X size={22} color="#fff" />
        </PressableScale>
      </View>
    </Modal>
  );
}
