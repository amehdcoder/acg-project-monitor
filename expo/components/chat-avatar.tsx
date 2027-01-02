import { Image } from "expo-image";
import { View } from "react-native";

import { Text } from "@/components/ui/Text";
import { initials, tone } from "@/lib/chat-core";
import { personTones } from "@/lib/theme";

/** A round picture for a chat or a person: its own image when it has one, otherwise initials on the person's colour. */
export function ChatAvatar({ name, imageUrl, size = 52 }: { name: string; imageUrl?: string | null | undefined; size?: number }) {
  const round = { width: size, height: size, borderRadius: size / 2 };
  if (imageUrl && /^https:\/\//.test(imageUrl)) {
    return <Image source={{ uri: imageUrl }} style={round} contentFit="cover" transition={150} accessibilityIgnoresInvertColors />;
  }
  return (
    <View className="items-center justify-center" style={[round, { backgroundColor: personTones[tone(name, personTones.length)] }]}>
      <Text className="font-bold text-white dark:text-white" style={{ fontSize: Math.round(size * 0.38) }}>
        {initials(name)}
      </Text>
    </View>
  );
}
