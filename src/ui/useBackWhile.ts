import { useEffect } from "react";
import { BackHandler } from "react-native";

/**
 * While `active`, Android's back button runs `onBack` instead of leaving the
 * screen, like ending a selection. Listeners added later run first, so a sheet
 * opened on top still closes before this runs. Pass a stable `onBack`.
 */
export function useBackWhile(active: boolean, onBack: () => void) {
  useEffect(() => {
    if (!active) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [active, onBack]);
}
