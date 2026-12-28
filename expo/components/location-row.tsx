import { useState } from "react";
import { View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { capturePosition, describePosition, type Position } from "@/lib/location";

/** An optional position for a visit or a case: asked for only when the person taps. */
export function LocationRow({ value, onChange }: { value: Position | null; onChange: (position: Position | null) => void }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const capture = async () => {
    setBusy(true);
    setProblem(null);
    const result = await capturePosition();
    if ("position" in result) onChange(result.position);
    else setProblem(result.problem);
    setBusy(false);
  };
  return (
    <View className="gap-stack">
      <Text className="text-[17px] font-semibold">Location (optional)</Text>
      {value ? <Text selectable className="text-[15px]">{describePosition(value)}</Text> : <Text className="text-[15px] text-muted-foreground">Not captured</Text>}
      {problem ? <Text accessibilityLiveRegion="polite" className="text-[13px] text-destructive">{problem}</Text> : null}
      <View className="flex-row flex-wrap gap-stack">
        <Button variant="tinted" disabled={busy} onPress={capture}>
          {busy ? "Finding you…" : value ? "Capture again" : "Capture where I am"}
        </Button>
        {value ? (
          <Button variant="ghost" onPress={() => onChange(null)}>
            Remove
          </Button>
        ) : null}
      </View>
    </View>
  );
}
