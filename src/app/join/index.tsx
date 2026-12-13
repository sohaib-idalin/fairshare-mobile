import { useState } from 'react';
import { View } from 'react-native';
import { router, type Href } from 'expo-router';
import { TopBar } from '@/ui/TopBar';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { Button } from '@/ui/Button';
import { inviteToken } from '@/features/cloud/inviteToken';

/** Paste an invite link someone sent, to open it here instead of in a browser. */
export default function JoinWithLink() {
  const [text, setText] = useState('');
  const token = inviteToken(text);
  return (
    <View className="flex-1 bg-bg" testID="join-paste-screen">
      <TopBar back title="Join with an invite link" />
      <Screen className="px-5 pt-2" followFocus>
        <Text tone="muted" className="mb-4">
          Paste the link a friend or group sent you. It looks like a web address that ends in /join/ and a code.
        </Text>
        <TextField
          label="Invite link"
          value={text}
          onChangeText={setText}
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          error={text.trim() && !token ? "That doesn't look like an invite link" : undefined}
          testID="join-link-field"
        />
        <Button className="mt-5" block size="lg" label="Open invite" disabled={!token} onPress={() => token && router.replace(`/join/${token}` as Href)} testID="join-open" />
      </Screen>
    </View>
  );
}
