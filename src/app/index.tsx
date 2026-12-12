import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Stage 1 placeholder: proves the build, fonts and colours reach the phone. */
export default function Start() {
  const insets = useSafeAreaInsets();
  return (
    <View className="flex-1 bg-bg px-5" style={{ paddingTop: insets.top + 24 }}>
      <Text className="font-bold text-headline text-fg">FairShare</Text>
      <Text className="mt-1 text-sm text-muted-fg">Version 2, first build</Text>
      <View className="mt-6 rounded-xl bg-primary p-5">
        <Text className="text-label font-medium text-primary-fg opacity-80">Overall balance</Text>
        <Text className="mt-1 text-display font-extrabold text-primary-fg">+1,250.00</Text>
      </View>
      <View className="mt-4 flex-row gap-3">
        <View className="flex-1 rounded-lg bg-credit-soft p-4">
          <Text className="text-label text-credit">You are owed</Text>
          <Text className="mt-1 text-title font-semibold text-credit">1,800.00</Text>
        </View>
        <View className="flex-1 rounded-lg bg-debt-soft p-4">
          <Text className="text-label text-debt">You owe</Text>
          <Text className="mt-1 text-title font-semibold text-debt">550.00</Text>
        </View>
      </View>
    </View>
  );
}
