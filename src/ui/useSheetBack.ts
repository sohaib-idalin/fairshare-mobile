import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";
import { BackHandler } from "react-native";
import type { BottomSheetModal } from "@gorhom/bottom-sheet";

/**
 * Lets Android's back button close a bottom sheet while it is open. Listeners
 * added later run first, so a sheet opened over another one closes first.
 * Returns the sheet's own ref and the two callbacks to pass to it.
 */
export function useSheetBack(ref: Ref<BottomSheetModal>) {
  const inner = useRef<BottomSheetModal>(null);
  useImperativeHandle(ref, () => inner.current as BottomSheetModal, []);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!shown) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      inner.current?.dismiss();
      return true;
    });
    return () => sub.remove();
  }, [shown]);
  return {
    inner,
    onChange: (i: number) => setShown(i >= 0),
    onHidden: () => setShown(false),
  };
}
