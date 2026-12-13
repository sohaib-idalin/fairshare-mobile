import { useEffect, useRef } from "react";
import { useShareIntentContext } from "expo-share-intent";
import {
  MAX_ATTACHMENTS,
  MAX_FILE_BYTES,
  type PendingAttachment,
} from "@/data/attachments";
import { shrinkPhoto } from "@/ui/ReceiptsField";
import { useToast } from "@/ui/Toast";
import { useQuickAdd } from "./store";

/**
 * When photos are shared to FairShare from another app (the Android share
 * sheet), shrinks them and asks which group the expense is for. The expense
 * form then opens with them attached as receipts.
 */
export function SharedReceipts() {
  const { hasShareIntent, shareIntent, resetShareIntent } =
    useShareIntentContext();
  const toast = useToast();
  const handled = useRef<unknown>(null);

  useEffect(() => {
    if (!hasShareIntent || handled.current === shareIntent) return;
    handled.current = shareIntent;
    const files = (shareIntent.files ?? []).filter((f) =>
      f.mimeType?.startsWith("image/"),
    );
    resetShareIntent();
    if (!files.length) {
      toast("FairShare can only add photos as receipts.");
      return;
    }
    // Not cancelled on re-render: the reset above re-renders this at once.
    void (async () => {
      const picked: PendingAttachment[] = [];
      for (const f of files.slice(0, MAX_ATTACHMENTS)) {
        try {
          const p = await shrinkPhoto({
            uri: f.path,
            width: f.width,
            height: f.height,
            fileName: f.fileName,
          });
          if (p.size > MAX_FILE_BYTES)
            toast(`${p.name} is too large, even after shrinking.`);
          else picked.push(p);
        } catch {
          toast("That photo couldn't be opened.");
        }
      }
      if (files.length > MAX_ATTACHMENTS)
        toast(`Only the first ${MAX_ATTACHMENTS} photos were added.`);
      if (picked.length)
        useQuickAdd.getState().open({ type: "pickGroup", receipts: picked });
    })();
  }, [hasShareIntent, shareIntent, resetShareIntent, toast]);

  return null;
}
