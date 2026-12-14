import { WebView } from "react-native-webview";
import { previewHtml, shareStatement } from "@/lib/statement";

/** What the statement's main button says on a phone. */
export const EXPORT_LABEL = "Share PDF";

/** The statement as it will look in the PDF. Pinch to zoom. */
export function StatementPaper({ html }: { html: string }) {
  return (
    <WebView
      testID="statement-preview"
      source={{ html: previewHtml(html) }}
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
  );
}

/** Makes the PDF and opens the share sheet for it. */
export async function exportStatement(html: string, title: string): Promise<void> {
  await shareStatement(html, title);
}
