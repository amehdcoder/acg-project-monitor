import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { Text } from "@/components/ui/Text";
import type { SubmitQuizOutput } from "@/lib/api.gen";
import { formatWhen } from "@/lib/dates";
import { countUp, trainingFooter, trainingValue } from "@/lib/quiz-core";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

type Training = NonNullable<SubmitQuizOutput["training"]>;

const COUNT_MS = 1200;

/**
 * The training a test belongs to in the project's logframe, and where its indicator stands with this person's
 * result counted. A qualitative indicator shows its result in words and no number.
 */
export function QuizTrainingCard({ training, animate }: { training: Training; animate: boolean }) {
  const colors = useThemeColors();
  const [share, setShare] = useState(animate ? 0 : 1);

  useEffect(() => {
    if (!animate) {
      setShare(1);
      return;
    }
    const began = Date.now();
    const timer = setInterval(() => {
      const next = Math.min(1, (Date.now() - began) / COUNT_MS);
      setShare(next);
      if (next >= 1) clearInterval(timer);
    }, 33);
    return () => clearInterval(timer);
  }, [animate, training.code, training.value]);

  const narrative = training.kind === "narrative";
  const shown = trainingValue(training, share, countUp);
  const filled = training.progress === null ? null : Math.max(0, Math.min(1, training.progress)) * share;

  return (
    <View className="gap-item rounded-card bg-card p-inset" accessibilityRole="summary">
      <View className="flex-row items-center gap-item">
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" className="h-[44px] w-[44px] items-center justify-center rounded-full bg-violet-100 dark:bg-violet-950">
          <SymbolView {...symbolProps("graduationcap.fill", { android: "school" })} size={22} tintColor={colors.primary} />
        </View>
        <View className="flex-1 gap-inline">
          <Text className="text-[13px] font-semibold uppercase text-muted-foreground" style={{ letterSpacing: 0.6 }}>
            Your training
          </Text>
          <Text accessibilityRole="header" className="text-[17px] font-semibold leading-[23px]">
            {training.title}
          </Text>
        </View>
      </View>

      {training.indicator ? (
        <View className="gap-inline">
          <Text className="text-[13px] font-semibold text-muted-foreground">What this training is measured by</Text>
          <Text className="text-[15px] leading-[22px]">{training.indicator}</Text>
        </View>
      ) : null}

      {narrative ? (
        <View className="gap-inline rounded-card bg-violet-50 p-inset dark:bg-violet-950">
          <Text className="text-[13px] font-semibold uppercase text-violet-800 dark:text-violet-200" style={{ letterSpacing: 0.6 }}>
            Result so far
          </Text>
          <Text className="text-[15px] leading-[22px] text-violet-950 dark:text-violet-50">{training.story}</Text>
        </View>
      ) : (
        <View className="gap-stack">
          <View className="flex-row flex-wrap items-end justify-between gap-item">
            <Text
              className="text-[40px] font-bold leading-[46px]"
              style={{ fontVariant: ["tabular-nums"] }}
              accessibilityLabel={`${training.valueText} ${training.label}`}
            >
              {shown}
            </Text>
            {training.targetText ? (
              <View className="flex-row items-center gap-inline pb-[6px]">
                <Text className="text-[15px] font-semibold text-muted-foreground">Target {training.targetText}</Text>
                {training.reached ? (
                  <View className="rounded-full bg-emerald-100 px-[10px] py-[3px] dark:bg-emerald-950">
                    <Text className="text-[13px] font-semibold text-emerald-800 dark:text-emerald-200">Reached</Text>
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
          <Text className="text-[15px] font-semibold leading-[21px]">{training.label}</Text>
          {filled !== null ? (
            <View
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: 100, now: Math.round((training.progress ?? 0) * 100) }}
              accessibilityLabel="Progress towards the training's target"
              className="h-[10px] overflow-hidden rounded-full bg-muted"
            >
              <View className="h-[10px] rounded-full bg-primary" style={{ width: `${Math.max(filled * 100, filled > 0 ? 3 : 0)}%` }} />
            </View>
          ) : null}
          <Text className="text-[15px] leading-[22px] text-muted-foreground">{training.story}</Text>
        </View>
      )}

      <View className="flex-row items-start gap-item border-t border-border pt-[12px]">
        <SymbolView {...symbolProps("checkmark.seal.fill", { android: "verified" })} size={22} tintColor={colors.primary} />
        <View className="flex-1 gap-inline">
          <Text className="text-[13px] font-semibold uppercase text-muted-foreground" style={{ letterSpacing: 0.6 }}>
            Your part
          </Text>
          <Text className="text-[15px] leading-[22px]">{training.yours}</Text>
        </View>
      </View>

      <Text className="text-[13px] leading-[18px] text-muted-foreground">{trainingFooter(training.people, training.updatedAt ? formatWhen(training.updatedAt) : null)}</Text>
    </View>
  );
}
