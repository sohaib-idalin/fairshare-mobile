import "../global.css";
import { useEffect } from "react";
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
import { initSettings, useSettings } from "@/features/settings/store";

SplashScreen.preventAutoHideAsync();
startApp();
initSettings();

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
  useEffect(() => {
    if (fontsLoaded) SplashScreen.hideAsync();
  }, [fontsLoaded]);
  if (!fontsLoaded) return null;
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
