import type { ReactNode } from "react";
import { View } from "react-native";

import { Text } from "@/components/ui/Text";

/** One question on a Records screen in its own card: the label, a red star when it must be answered, a hint, then the answer. */
export function FieldCard({ label, hint, required = false, children }: { label: string; hint?: string; required?: boolean; children: ReactNode }) {
  return (
    <View className="gap-item rounded-control border border-border bg-card p-inset">
      <View className="gap-inline">
        <Text className="text-[17px] font-medium" accessibilityLabel={required ? `${label}, required` : label}>
          {label}
          {required ? <Text className="text-[17px] font-medium text-destructive"> *</Text> : null}
        </Text>
        {hint ? <Text className="text-[15px] text-muted-foreground">{hint}</Text> : null}
      </View>
      {children}
    </View>
  );
}
