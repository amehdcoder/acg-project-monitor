import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { capturePhoto, forgetPhotos, photosAvailable, photoUri, type PhotoSource } from "@/lib/photos";
import type { LocalPhoto } from "@/lib/photos-core";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

interface Props {
  /** Read aloud with the picture and its buttons. */
  label: string;
  value: LocalPhoto | null;
  onChange: (photo: LocalPhoto | null) => void;
}

/** One picture for a record: taken with the camera or chosen from the phone, shown at once, replaceable and removable. */
export function PhotoField({ label, value, onChange }: Props) {
  const c = useThemeColors();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const add = async (source: PhotoSource) => {
    setBusy(true);
    setProblem(null);
    const result = await capturePhoto(source);
    setBusy(false);
    if ("photo" in result) {
      if (value) forgetPhotos([value]);
      onChange(result.photo);
    } else if ("problem" in result) setProblem(result.problem);
  };

  if (!photosAvailable && !value) {
    return <Text className="text-[15px] text-muted-foreground">Pictures are not available in this version of the app. Update the app to attach one.</Text>;
  }

  return (
    <View className="gap-item">
      {value ? (
        <View className="aspect-[4/3] w-full overflow-hidden rounded-control border border-border bg-muted">
          <Image source={{ uri: photoUri(value) }} style={{ flex: 1 }} contentFit="cover" transition={150} accessibilityLabel={label} />
          {busy ? (
            <View className="absolute inset-0 items-center justify-center bg-background/60">
              <ActivityIndicator />
            </View>
          ) : null}
        </View>
      ) : (
        <View className="min-h-[112px] w-full items-center justify-center gap-inline rounded-control border border-dashed border-border bg-muted px-inset py-item">
          {busy ? <ActivityIndicator /> : <SymbolView {...symbolProps("camera")} size={28} tintColor={c.mutedForeground} />}
          <Text className="text-center text-[15px] text-muted-foreground">{busy ? "Preparing the picture…" : "No picture yet"}</Text>
        </View>
      )}
      <View className="flex-row gap-stack">
        <Button variant="tinted" className="flex-1" disabled={busy} onPress={() => void add("camera")} accessibilityLabel={`${value ? "Retake" : "Take"} ${label}`}>
          {value ? "Retake" : "Take photo"}
        </Button>
        <Button variant="tinted" className="flex-1" disabled={busy} onPress={() => void add("library")} accessibilityLabel={`Choose ${label} from this phone`}>
          {value ? "Choose another" : "Choose photo"}
        </Button>
      </View>
      {value ? (
        <View className="flex-row">
          <Button
            variant="ghost"
            disabled={busy}
            accessibilityLabel={`Remove ${label}`}
            onPress={() => {
              forgetPhotos([value]);
              setProblem(null);
              onChange(null);
            }}
          >
            Remove picture
          </Button>
        </View>
      ) : null}
      {problem ? (
        <Text accessibilityLiveRegion="polite" className="text-[13px] text-destructive">
          {problem}
        </Text>
      ) : null}
      <Text className="text-[13px] text-muted-foreground">Kept on this phone and sent with the record.</Text>
    </View>
  );
}
