import "../global.css";
import { useEffect, useState } from "react";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { ShareIntentProvider } from "@/platform/shareIntent";
import { SafeAreaProvider } from "react-native-safe-area-context";
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
} from "@expo-google-fonts/inter";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { ThemeProvider } from "@/ui/theme/ThemeProvider";
import { ToastProvider } from "@/ui/Toast";
import { startApp } from "@/lib/startup";
import { prepareStorage } from "@/platform/storageReady";
import { initSettings, useSettings } from "@/features/settings/store";
import { perfEvent, watchBusy } from "@/lib/perf";

watchBusy();

SplashScreen.preventAutoHideAsync();

// A phone starts at once. A browser first waits for its database to load.
const storage = prepareStorage();
const starting = storage
  ? storage.then(() => {
      startApp();
      initSettings();
    })
  : null;
if (!starting) {
  startApp();
  initSettings();
}

export default function RootLayout() {
  const theme = useSettings((st) => st.theme);
  const accent = useSettings((st) => st.accent);
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
  });
  const [started, setStarted] = useState(starting === null);
  useEffect(() => {
    if (starting) void starting.then(() => setStarted(true));
  }, []);
  useEffect(() => {
    if (fontsLoaded && started) {
      perfEvent("splash-hidden");
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, started]);
  if (!fontsLoaded || !started) return null;
  return (
    <ShareIntentProvider>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <KeyboardProvider>
            <ThemeProvider theme={theme} accent={accent}>
              <BottomSheetModalProvider>
                <ToastProvider>
                  <StatusBar
                    style={
                      theme === "system"
                        ? "auto"
                        : theme === "dark"
                          ? "light"
                          : "dark"
                    }
                  />
                  <Stack
                    screenOptions={{
                      headerShown: false,
                      animation: "fade",
                      animationDuration: 200,
                    }}
                  />
                </ToastProvider>
              </BottomSheetModalProvider>
            </ThemeProvider>
          </KeyboardProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </ShareIntentProvider>
  );
}
