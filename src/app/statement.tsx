import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { WebView } from "react-native-webview";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Share2 } from "lucide-react-native";
import { TopBar } from "@/ui/TopBar";
import { Text } from "@/ui/Text";
import { Button } from "@/ui/Button";
import { useToast } from "@/ui/Toast";
import { previewHtml, shareStatement } from "@/lib/statement";
import { pendingStatement } from "@/lib/statementPreview";

/**
 * The statement as it will look in the PDF, before it goes anywhere. Pinch
 * to zoom; Share PDF makes the file and opens the share sheet.
 */
export default function StatementPreviewScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [doc] = useState(pendingStatement);
  const [busy, setBusy] = useState(false);

  const share = async () => {
    if (!doc) return;
    setBusy(true);
    try {
      await shareStatement(doc.html, doc.title);
    } catch {
      toast("The statement couldn't be made.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="flex-1 bg-bg" testID="statement-screen">
      <TopBar title="Statement preview" {...(doc ? { subtitle: doc.title } : {})} back />
      {doc ? (
        <View className="flex-1 overflow-hidden border-y border-border bg-muted">
          <WebView
            testID="statement-preview"
            source={{ html: previewHtml(doc.html) }}
            originWhitelist={["about:*"]}
            // Nothing in a statement needs to run or go anywhere.
            javaScriptEnabled={false}
            onShouldStartLoadWithRequest={(r) => r.url.startsWith("about:")}
            setSupportMultipleWindows={false}
            scalesPageToFit
            setBuiltInZoomControls
            setDisplayZoomControls={false}
            style={{ backgroundColor: "transparent" }}
          />
        </View>
      ) : (
        <View className="flex-1 items-center justify-center px-8">
          <Text tone="muted" className="text-center">
            Open the statement again from the group or friend page.
          </Text>
        </View>
      )}
      <View
        className="flex-row gap-3 bg-bg px-4 pt-3"
        style={{ paddingBottom: insets.bottom + 12 }}
      >
        <Button
          label="Close"
          variant="secondary"
          className="flex-1"
          block
          onPress={() => router.back()}
        />
        <Button
          testID="statement-share"
          label="Share PDF"
          icon={Share2}
          className="flex-1"
          block
          loading={busy}
          disabled={!doc || busy}
          onPress={() => void share()}
        />
      </View>
    </View>
  );
}
