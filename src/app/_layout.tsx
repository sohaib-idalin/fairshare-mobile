import "@/platform/polyfills";
import "../global.css";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
} from "@expo-google-fonts/inter";
import { initAuth, useAuth } from "@/cloud/auth";
import { initPush } from "@/cloud/push";
import { installFileRemover } from "@/platform/files";
import { db } from "@/data/db";
import { setDisplayNameProvider } from "@/data/envelope";
import { purgeOldTrash } from "@/data/repos";
import { useSettings } from "@/state/settings";
import { initSync } from "@/sync/controller";
import { sqliteBackend } from "@/platform/sqlite-backend";
import { ThemeProvider, useTheme } from "@/theme/theme";
import { FairSharePaperProvider } from "@/theme/paper";
import { ToastHost } from "@/ui/Toast";
import { QuickAddHost } from "@/features/quickadd";
import { Onboarding } from "@/features/Onboarding";
import { Text } from "@/ui/Text";

void SplashScreen.preventAutoHideAsync();

// Edits and comments carry the editor's name, so people in a shared group see
// who changed what instead of "You" on every line. Same order as the sync code.
setDisplayNameProvider(() => useSettings.getState().displayName || useAuth.getState().user?.name || "You");

function useDatabase(): { ready: boolean; error: string | null } {
  const [state, setState] = useState<{ ready: boolean; error: string | null }>({
    ready: db.isOpen,
    error: null,
  });
  useEffect(() => {
    if (db.isOpen) return;
    db.open(sqliteBackend())
      .then(() => {
        setState({ ready: true, error: null });
        // Trash promises 90 days; this is where older items finally go.
        void purgeOldTrash().catch((e: unknown) => console.warn("[trash] sweep failed", e));
        // Sign-in and sync start only once the data on the phone is loaded.
        void initAuth().then(() => {
          initSync();
          initPush();
          installFileRemover();
        });
      })
      .catch((e: unknown) =>
        setState({
          ready: false,
          error: e instanceof Error ? e.message : String(e),
        }),
      );
  }, []);
  return state;
}

function Shell() {
  const { c, scheme, vars } = useTheme();
  return (
    <View style={[{ flex: 1, backgroundColor: c.bg }, vars]}>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <KeyboardProvider>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: c.bg },
            animation: "slide_from_right",
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="friend/[id]" />
          <Stack.Screen name="group/[id]" />
          <Stack.Screen name="expense/[id]" />
          <Stack.Screen name="join/[token]" />
          <Stack.Screen name="s/[token]" />
          <Stack.Screen name="settings/account" />
          <Stack.Screen name="settings/backups" />
          <Stack.Screen name="settings/notifications" />
          <Stack.Screen name="settings/privacy" />
          <Stack.Screen name="settings/trash" />
          <Stack.Screen name="settings/rates" />
          <Stack.Screen
            name="search"
            options={{ animation: "fade_from_bottom" }}
          />
          <Stack.Screen name="auth/callback" options={{ animation: "fade" }} />
        </Stack>
        <QuickAddHost />
        <Onboarding />
      </KeyboardProvider>
      {/* Last, so a toast shows above the screens. */}
      <ToastHost />
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
  });
  const { ready, error } = useDatabase();
  const done = (fontsLoaded || !!fontError) && (ready || !!error);

  useEffect(() => {
    if (done) void SplashScreen.hideAsync();
  }, [done]);

  if (!done) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <FairSharePaperProvider>
          {error ? (
            <View
              style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                padding: 24,
              }}
            >
              <Text variant="heading" center>
                FairShare couldn’t open its data
              </Text>
              <Text tone="muted" center>
                {error}
              </Text>
            </View>
          ) : (
            <Shell />
          )}
          </FairSharePaperProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
