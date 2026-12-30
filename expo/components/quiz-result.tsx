import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { View, type LayoutChangeEvent } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { ProgressRing } from "@/components/native";
import { QuizTrainingCard } from "@/components/quiz-training";
import { Burst } from "@/components/ui/Burst";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import type { SubmitQuizOutput } from "@/lib/api.gen";
import { formatWhen } from "@/lib/dates";
import { tempo, useReduceMotion } from "@/lib/motion";
import { countUp, gain, RESULT_TONES, testName } from "@/lib/quiz-core";
import { symbolProps } from "@/lib/symbols";
import { useAppColorScheme } from "@/lib/theme";

type Result = SubmitQuizOutput;
type Attempt = NonNullable<Result["pre"]>;

const COUNT_MS = 1400;
const RING = 196;

const points = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(1));

function AttemptTile({ label, attempt, note }: { label: string; attempt: Attempt | null; note?: string | null }) {
  return (
    <View className="flex-1 gap-inline rounded-card bg-card p-inset">
      <Text className="text-[13px] font-semibold uppercase text-muted-foreground" style={{ letterSpacing: 0.6 }}>
        {label}
      </Text>
      {attempt ? (
        <>
          <Text className="text-[28px] font-bold leading-[34px]" style={{ fontVariant: ["tabular-nums"] }}>
            {Math.round(attempt.percentage)}%
          </Text>
          <Text className="text-[13px] text-muted-foreground">{attempt.completedAt ? formatWhen(attempt.completedAt) : `${points(attempt.score)} of ${points(attempt.total)} points`}</Text>
          {note ? <Text className="text-[13px] font-semibold text-emerald-700 dark:text-emerald-300">{note}</Text> : null}
        </>
      ) : (
        <Text className="text-[15px] text-muted-foreground">Not taken yet</Text>
      )}
    </View>
  );
}

/**
 * The end of a quiz: the score counting up inside its ring, the administrator's message, and the pre-test beside
 * the post-test. A score just earned arrives with a burst when it is a pass; one opened later simply stands.
 */
export function QuizResultView({
  result,
  fresh,
  sending,
  sendProblem,
  justSent,
  onSendToKobo,
  onDone,
}: {
  result: Result;
  /** True for a score earned a moment ago, false for one opened again later. */
  fresh: boolean;
  sending?: boolean;
  /** Why the last try to send the attempt to KoboToolbox again did not get an answer. */
  sendProblem?: string | null;
  /** True when the attempt reached KoboToolbox on a try made from this screen. */
  justSent?: boolean;
  onSendToKobo?: (() => void) | undefined;
  onDone: () => void;
}) {
  const dark = useAppColorScheme() === "dark";
  const reduce = useReduceMotion();
  const tone = RESULT_TONES[result.passed ? "passed" : "notYet"][dark ? "dark" : "light"];
  const target = Math.round(result.percentage);
  const animate = fresh && !reduce;
  const [shown, setShown] = useState(animate ? 0 : target);
  const [burst, setBurst] = useState(0);
  const [origin, setOrigin] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (!animate) {
      setShown(target);
      // Under Reduce Motion the burst is a still glow; it still marks a pass just earned.
      if (fresh && result.passed) setBurst((n) => n + 1);
      return;
    }
    const began = Date.now();
    const timer = setInterval(() => {
      const share = (Date.now() - began) / COUNT_MS;
      setShown(countUp(target, share));
      if (share >= 1) {
        clearInterval(timer);
        if (result.passed) setBurst((n) => n + 1);
      }
    }, 33);
    return () => clearInterval(timer);
  }, [animate, fresh, target, result.passed]);

  const rise = (step: number) => (animate ? FadeInDown.duration(tempo.card).delay(step * 110) : undefined);
  const placeRing = (event: LayoutChangeEvent) => {
    const { x, y, width, height } = event.nativeEvent.layout;
    setOrigin({ x: x + width / 2, y: y + height / 2 });
  };
  const improved = gain(result.pre, result.post);
  const title = result.already ? `${testName(result.test)} already completed` : `${testName(result.test)} complete`;

  return (
    <View className="gap-group">
      <View className="overflow-hidden rounded-card" style={{ backgroundColor: tone.ground }}>
        <View className="items-center gap-item px-inset py-group">
          <Animated.View entering={rise(0)} className="items-center gap-stack">
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" className="h-[64px] w-[64px] items-center justify-center rounded-full" style={{ backgroundColor: tone.tile }}>
              <SymbolView {...(result.passed ? symbolProps("trophy.fill", { android: "emoji_events" }) : symbolProps("scope", { android: "target" }))} size={32} tintColor={tone.accent} />
            </View>
            <Text accessibilityRole="header" className="text-center text-[22px] font-bold leading-[28px]" style={{ color: tone.ink }}>
              {title}
            </Text>
          </Animated.View>
          <Animated.View entering={rise(1)} onLayout={placeRing} className="py-stack">
            <ProgressRing
              progress={shown / 100}
              size={RING}
              stroke={14}
              color={tone.accent}
              label={`${shown}%`}
              caption={`${points(result.score)} of ${points(result.total)} points`}
              accessibilityLabel={`Your score: ${target} percent, ${points(result.score)} of ${points(result.total)} points`}
            />
          </Animated.View>
          <Animated.View entering={rise(2)} className="items-center gap-stack self-stretch">
            <Text className="text-center text-[17px] font-semibold leading-[24px]" style={{ color: tone.ink }}>
              {result.message}
            </Text>
            <Text className="text-center text-[15px]" style={{ color: tone.ink, opacity: 0.8 }}>
              {result.passed ? `Pass mark ${Math.round(result.passingScore)}% reached` : `Pass mark ${Math.round(result.passingScore)}%`}
            </Text>
          </Animated.View>
        </View>
        {/* Over the whole card, from the ring's centre; it never takes touches. */}
        <Burst trigger={burst} origin={origin} palette={[...tone.confetti]} haptic={target < 100} />
      </View>

      <Animated.View entering={rise(3)} className="gap-item">
        <View className="flex-row gap-item">
          <AttemptTile label="Pre-test" attempt={result.pre} />
          <AttemptTile label="Post-test" attempt={result.post} note={improved ? `Up ${improved} points` : null} />
        </View>
        {result.already ? (
          <Text className="text-[15px] leading-[22px] text-muted-foreground">
            Each test is taken once. The next one appears in Quizzes as soon as an administrator opens it.
          </Text>
        ) : null}
        {result.kobo === "waiting" ? (
          <View className="gap-item rounded-card bg-card p-inset">
            <Text className="text-[15px] leading-[22px]">Your score is saved. It has not reached KoboToolbox yet.</Text>
            {result.koboNote ? <Text className="text-[15px] leading-[22px] text-muted-foreground">{result.koboNote}</Text> : null}
            {sendProblem ? (
              <Text accessibilityLiveRegion="polite" className="text-[15px] leading-[22px] text-destructive">
                {sendProblem}
              </Text>
            ) : null}
            {onSendToKobo ? (
              <Button variant="tinted" disabled={sending === true} onPress={onSendToKobo}>
                {sending ? "Sending to KoboToolbox…" : "Send to KoboToolbox again"}
              </Button>
            ) : null}
          </View>
        ) : result.kobo === "sent" && justSent ? (
          <Text accessibilityLiveRegion="polite" className="text-[15px] leading-[22px] text-emerald-700 dark:text-emerald-300">
            Your attempt is now in KoboToolbox too.
          </Text>
        ) : null}
      </Animated.View>

      {result.training ? (
        <Animated.View entering={rise(4)}>
          <QuizTrainingCard training={result.training} animate={animate} />
        </Animated.View>
      ) : null}

      <Animated.View entering={rise(5)}>
        <Button className="min-h-[52px]" onPress={onDone}>
          Back to quizzes
        </Button>
      </Animated.View>
    </View>
  );
}
