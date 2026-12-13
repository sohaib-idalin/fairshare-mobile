import { useState } from "react";
import { Image, Modal, Pressable as RNPressable, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import { File } from "expo-file-system";
import { Camera, ImagePlus, X } from "lucide-react-native";
import {
  MAX_ATTACHMENTS,
  MAX_FILE_BYTES,
  pendingFromPick,
  type PendingAttachment,
} from "@/data/attachments";
import { Pressable } from "./Pressable";
import { Text } from "./Text";
import { Icon } from "./Icon";
import { useToast } from "./Toast";

/** Shrinks a photo to at most 1600 px on its long side, as JPEG. */
export async function shrinkPhoto(asset: {
  uri: string;
  width?: number | null;
  height?: number | null;
  fileName?: string | null;
}): Promise<PendingAttachment> {
  if (!asset.width || !asset.height) {
    // A shared file may come without its size: read it first.
    const probe = await manipulateAsync(asset.uri, []);
    asset = { ...asset, width: probe.width, height: probe.height };
  }
  const width = asset.width ?? 0;
  const height = asset.height ?? 0;
  const long = Math.max(width, height);
  const resize =
    long > 1600
      ? [
          {
            resize:
              width >= height ? { width: 1600 } : { height: 1600 },
          },
        ]
      : [];
  const out = await manipulateAsync(asset.uri, resize, {
    compress: 0.72,
    format: SaveFormat.JPEG,
  });
  let size = 0;
  try {
    size = new File(out.uri).size ?? 0;
  } catch {
    /* size unknown */
  }
  return pendingFromPick({
    uri: out.uri,
    name: (asset.fileName ?? "receipt").replace(/\.\w+$/, "") + ".jpg",
    mime: "image/jpeg",
    size,
    width: out.width,
    height: out.height,
  });
}

/** Up to five receipt photos, from the camera or the gallery. */
export function ReceiptsField({
  value,
  onChange,
  label = "Receipts",
  readOnly,
}: {
  value: PendingAttachment[];
  onChange?: (v: PendingAttachment[]) => void;
  label?: string;
  /** Shows the photos to open, with no add or remove buttons. Hidden when empty. */
  readOnly?: boolean;
}) {
  const toast = useToast();
  const [viewing, setViewing] = useState<PendingAttachment | null>(null);
  const room = readOnly ? 0 : MAX_ATTACHMENTS - value.length;

  const add = async (from: "camera" | "library") => {
    if (room <= 0) return;
    if (from === "camera") {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted)
        return toast(
          "Camera access is off. You can turn it on in Android settings.",
        );
    }
    const opts: ImagePicker.ImagePickerOptions = {
      mediaTypes: ["images"],
      quality: 1,
      allowsMultipleSelection: from === "library",
      selectionLimit: room,
    };
    const res =
      from === "camera"
        ? await ImagePicker.launchCameraAsync(opts)
        : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled) return;
    const picked: PendingAttachment[] = [];
    for (const a of res.assets.slice(0, room)) {
      try {
        const p = await shrinkPhoto(a);
        if (p.size > MAX_FILE_BYTES)
          toast(`${p.name} is too large, even after shrinking.`);
        else picked.push(p);
      } catch {
        toast("That photo couldn't be opened.");
      }
    }
    if (picked.length) onChange?.([...value, ...picked]);
  };

  if (readOnly && value.length === 0) return null;
  return (
    <View>
      <Text variant="label" tone="muted" className="mb-1.5">
        {label}
        {value.length && !readOnly
          ? ` (${value.length}/${MAX_ATTACHMENTS})`
          : ""}
      </Text>
      <View className="flex-row flex-wrap gap-2">
        {value.map((a) => (
          <View
            key={a.id}
            className="h-20 w-20 overflow-hidden rounded-md border border-border bg-muted"
          >
            <Pressable
              onPress={() => setViewing(a)}
              accessibilityRole="imagebutton"
              accessibilityLabel={`Open ${a.name}`}
            >
              <Image
                source={{ uri: a.uri }}
                className="h-20 w-20"
                resizeMode="cover"
              />
            </Pressable>
            {readOnly ? null : (
              <Pressable
                onPress={() => onChange?.(value.filter((x) => x.id !== a.id))}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${a.name}`}
                className="absolute right-1 top-1 h-6 w-6 items-center justify-center rounded-full bg-scrim/60"
              >
                <Icon icon={X} size={14} tone="primary-fg" />
              </Pressable>
            )}
          </View>
        ))}
        {room > 0 ? (
          <>
            <Pressable
              onPress={() => void add("camera")}
              accessibilityRole="button"
              accessibilityLabel="Take a photo of a receipt"
              className="h-20 w-20 items-center justify-center gap-1 rounded-md border border-dashed border-border"
            >
              <Icon icon={Camera} size={20} tone="muted-fg" />
              <Text variant="caption" tone="muted">
                Camera
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void add("library")}
              accessibilityRole="button"
              accessibilityLabel="Add a receipt from your photos"
              className="h-20 w-20 items-center justify-center gap-1 rounded-md border border-dashed border-border"
            >
              <Icon icon={ImagePlus} size={20} tone="muted-fg" />
              <Text variant="caption" tone="muted">
                Photos
              </Text>
            </Pressable>
          </>
        ) : null}
      </View>
      <Modal
        visible={!!viewing}
        transparent
        animationType="fade"
        onRequestClose={() => setViewing(null)}
        statusBarTranslucent
      >
        <RNPressable
          className="flex-1 items-center justify-center bg-black/90"
          onPress={() => setViewing(null)}
          accessibilityLabel="Close photo"
        >
          {viewing ? (
            <Image
              source={{ uri: viewing.uri }}
              className="h-full w-full"
              resizeMode="contain"
            />
          ) : null}
        </RNPressable>
      </Modal>
    </View>
  );
}
