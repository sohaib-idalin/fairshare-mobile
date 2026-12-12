import * as Clipboard from 'expo-clipboard';
import { Platform, Share } from 'react-native';
import { toast } from '@/ui/Toast';

export async function copyLink(url: string): Promise<void> {
  await Clipboard.setStringAsync(url);
  toast('Link copied');
}

export async function shareLink(url: string, title: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      const nav = globalThis.navigator as Navigator | undefined;
      if (nav?.share) await nav.share({ title, url });
      else await copyLink(url);
      return;
    }
    await Share.share({ message: `${title}\n${url}`, url, title });
  } catch {
    // The person closed the share sheet.
  }
}
