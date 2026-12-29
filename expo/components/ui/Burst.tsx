import {
  Atlas,
  BlurMask,
  Canvas,
  Circle,
  Group,
  RadialGradient,
  Rect,
  Skia,
  useRSXformBuffer,
  useRectBuffer,
  useTexture,
  vec,
} from "@shopify/react-native-skia";
import { useEffect, useMemo, useRef, useState } from "react";
import { PixelRatio, StyleSheet, View } from "react-native";
import { useDerivedValue, useFrameCallback, useSharedValue } from "react-native-reanimated";

import { success } from "@/lib/haptics";
import { useReduceMotion } from "@/lib/motion";
import { useThemeColors } from "@/lib/theme";

import { rand } from "./scene";

const DURATION = 2.2;
const STILL_AGE = 0.45;
const STILL_HOLD = 1.2;
const DPR = PixelRatio.get();
const CELL = 16;
// Strip widths for four flip phases: confetti turning edge-on is a narrower sprite, since RSXform can't skew.
const FLIP = [10, 7.5, 4, 1.5];
const SHEET = { width: CELL * FLIP.length * DPR, height: CELL * DPR };
const GRAVITY = 1100;
const DRAG = 2.4;

export type BurstProps = {
  /** Fires the burst each time it changes to a new non-zero value (e.g. a counter). */
  trigger: number;
  /** Where the earned thing sits, in the Burst's own coordinates; it fills its parent. */
  origin: { x: number; y: number };
  /** Confetti colors from the app's palette; defaults to the accent. */
  palette?: string[];
  count?: number;
  /** Plays the success haptic with the burst. */
  haptic?: boolean;
};

/** Confetti, a flash and a ring of light from what was just earned; an overlay that never takes touches. */
export function Burst({ trigger, origin, palette, count = 90, haptic = true }: BurstProps) {
  const theme = useThemeColors();
  const colorsIn = palette?.length ? palette : [theme.primary];
  const reduce = useReduceMotion();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const age = useSharedValue(-1);
  const frame = useFrameCallback((f) => {
    "worklet";
    age.value += Math.min(f.timeSincePreviousFrame ?? 16, 50) / 1000;
  }, false);

  // A screen that mounts with a stored counter has earned nothing new.
  const seen = useRef(trigger);
  useEffect(() => {
    if (trigger === seen.current) return;
    seen.current = trigger;
    if (trigger === 0) return;
    if (haptic) success();
    age.value = reduce ? STILL_AGE : 0;
    if (!reduce) frame.setActive(true);
    const stop = () => {
      frame.setActive(false);
      age.value = -1;
    };
    const id = setTimeout(stop, (reduce ? STILL_HOLD : DURATION) * 1000);
    return () => {
      clearTimeout(id);
      stop();
    };
    // Fires on a new trigger only; the other values are read at that moment.
  }, [trigger]);

  const sheet = useTexture(
    <Group transform={[{ scale: DPR }]}>
      {FLIP.map((w, f) => (
        <Rect key={f} x={f * CELL + (CELL - w) / 2} y={1} width={w} height={CELL - 2} color="white" />
      ))}
    </Group>,
    SHEET,
  );
  const key = colorsIn.join();
  const tints = useMemo(
    () => Array.from({ length: count }, (_, i) => Skia.Color(colorsIn[i % colorsIn.length])),
    [count, key],
  );
  const glow = useMemo(() => {
    const c = Skia.Color(colorsIn[0]);
    const lit = (a: number) => Float32Array.of(0.4 * c[0] + 0.6, 0.4 * c[1] + 0.6, 0.4 * c[2] + 0.6, a);
    return { center: lit(0.8), mid: lit(0.18), edge: lit(0), ring: lit(0.9) };
  }, [key]);

  const ox = origin.x;
  const oy = origin.y;
  const sprites = useRectBuffer(count, (r, i) => {
    "worklet";
    const a = Math.max(age.value, 0);
    const flip = Math.abs(Math.cos(a * (5 + 7 * rand(i, 5)) + rand(i, 6) * 6.28));
    const f = Math.min(FLIP.length - 1, Math.floor((1 - flip) * FLIP.length));
    r.setXYWH(f * CELL * DPR, 0, CELL * DPR, CELL * DPR);
  });
  const transforms = useRSXformBuffer(count, (xf, i) => {
    "worklet";
    const a = Math.max(age.value, 0);
    const theta = -Math.PI / 2 + (rand(i, 1) - 0.5) * 2.4;
    const v = 520 + 620 * rand(i, 2);
    // Closed-form linear drag plus gravity, so each strip is a pure function of its age.
    const e = (1 - Math.exp(-DRAG * a)) / DRAG;
    const x = ox + Math.cos(theta) * v * e + Math.sin(a * (3 + 3 * rand(i, 7)) + i) * 14 * Math.min(a * 2, 1);
    const y = oy + (GRAVITY / DRAG) * a + (Math.sin(theta) * v - GRAVITY / DRAG) * e;
    const spin = rand(i, 3) * 6.28 + a * (3 + 7 * rand(i, 4));
    const s = (0.8 + 0.6 * rand(i, 8)) / DPR;
    const c = Math.cos(spin) * s;
    const sn = Math.sin(spin) * s;
    const half = (CELL * DPR) / 2;
    xf.set(c, sn, x - c * half + sn * half, y - sn * half - c * half);
  });

  const visible = useDerivedValue(() => (age.value < 0 ? 0 : 1 - Math.max(0, (age.value - (DURATION - 0.5)) / 0.5)));
  const ring = useDerivedValue(() => 18 + 200 * (1 - Math.pow(1 - Math.min(Math.max(age.value, 0) / 0.45, 1), 3)));
  const ringOpacity = useDerivedValue(() => (age.value < 0 ? 0 : Math.pow(Math.max(0, 1 - age.value / 0.45), 2)));
  const ringWidth = useDerivedValue(() => 1 + 6 * Math.max(0, 1 - age.value / 0.45));
  const flash = useDerivedValue(() => (age.value < 0 ? 0 : Math.max(0, 1 - Math.abs(age.value - 0.08) / 0.35)));
  const flashR = Math.max(size.width, 1) * 0.7;

  return (
    // A web Canvas ignores pointerEvents, so the wrapper keeps the overlay from swallowing taps.
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {size.width > 0 && (
        <Canvas style={{ width: size.width, height: size.height }}>
          <Group blendMode="plus">
            <Circle cx={ox} cy={oy} r={flashR} opacity={flash}>
              <RadialGradient
                c={vec(ox, oy)}
                r={flashR}
                colors={[glow.center, glow.mid, glow.edge]}
                positions={[0, 0.25, 1]}
              />
            </Circle>
            <Circle
              cx={ox}
              cy={oy}
              r={ring}
              style="stroke"
              strokeWidth={ringWidth}
              color={glow.ring}
              opacity={ringOpacity}
            >
              <BlurMask blur={3} style="normal" />
            </Circle>
          </Group>
          <Group opacity={visible}>
            <Atlas image={sheet} sprites={sprites} transforms={transforms} colors={tints} colorBlendMode="modulate" />
          </Group>
        </Canvas>
      )}
    </View>
  );
}
