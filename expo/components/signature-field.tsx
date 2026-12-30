import { SymbolView } from "expo-symbols";
import { useMemo, useRef, useState } from "react";
import { Image, Modal, PanResponder, Pressable, View, type LayoutChangeEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { isSignaturePicture, MAX_SIGNATURE_POINTS, SIGNATURE_INK, SIGNATURE_PAPER, signatureImage, signatureStrokes } from "@/lib/special-core";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

const PREVIEW = 132;

interface Props {
  label: string;
  /** The signature as the picture that is sent, or nothing when not signed yet. */
  value: string | null;
  onChange: (value: string | null) => void;
}

/**
 * A signature: a box that shows what was signed, and a full-screen page to sign on. Signing happens on its own
 * page, as in KoboCollect, so the form never scrolls away under the finger and there is room for a whole name.
 */
export function SignatureField({ label, value, onChange }: Props) {
  const c = useThemeColors();
  const [open, setOpen] = useState(false);
  const drawn = useMemo(() => signatureStrokes(value), [value]);
  const picture = !drawn && isSignaturePicture(value) ? value : null;
  const signed = !!drawn || !!picture;

  return (
    <View className="gap-item">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={signed ? `${label}. Signed. Opens the page to sign again.` : `${label}. Not signed. Opens the page to sign.`}
        onPress={() => setOpen(true)}
        className={signed ? "w-full items-center justify-center overflow-hidden rounded-control border border-border active:opacity-80" : "w-full items-center justify-center gap-stack overflow-hidden rounded-control border border-dashed border-border bg-card active:opacity-80"}
        // What was signed is shown as ink on paper, in light and dark alike.
        style={signed ? { height: PREVIEW, backgroundColor: SIGNATURE_PAPER } : { height: PREVIEW }}
      >
        {drawn ? (
          <Svg width="100%" height={PREVIEW - 16} viewBox={drawn.frame} preserveAspectRatio="xMidYMid meet">
            {drawn.strokes.map((d, index) => (
              <Path key={index} d={d} stroke={SIGNATURE_INK} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            ))}
          </Svg>
        ) : picture ? (
          <Image source={{ uri: picture }} accessibilityIgnoresInvertColors resizeMode="contain" style={{ width: "100%", height: PREVIEW - 16 }} />
        ) : (
          <>
            <SymbolView {...symbolProps("pencil")} size={26} tintColor={c.mutedForeground} />
            <Text className="text-[16px] font-semibold">Tap to sign</Text>
            <Text className="px-inset text-center text-[13px] text-muted-foreground">Opens a page to sign on with a finger</Text>
          </>
        )}
      </Pressable>
      {signed ? (
        <View className="flex-row flex-wrap items-center gap-item">
          <View className="flex-row items-center gap-inline">
            <SymbolView {...symbolProps("checkmark.circle")} size={18} tintColor={c.primary} />
            <Text className="text-[15px] font-semibold">Signed</Text>
          </View>
          <Button variant="tinted" onPress={() => setOpen(true)} accessibilityLabel={`Sign again: ${label}`}>
            Sign again
          </Button>
          <Button variant="ghost" onPress={() => onChange(null)} accessibilityLabel={`Clear ${label}`}>
            Clear signature
          </Button>
        </View>
      ) : null}
      {open ? (
        <SignaturePage
          label={label}
          onCancel={() => setOpen(false)}
          onDone={(image) => {
            onChange(image);
            setOpen(false);
          }}
        />
      ) : null}
    </View>
  );
}

/** The page to sign on: the whole screen, with Cancel, Clear and Done in thumb reach. */
function SignaturePage({ label, onCancel, onDone }: { label: string; onCancel: () => void; onDone: (image: string) => void }) {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  // Finished strokes, and the one under the finger: only that one is drawn again as the finger moves.
  const [strokes, setStrokes] = useState<string[]>([]);
  const [current, setCurrent] = useState<string | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const done = useRef<string[]>([]);
  const live = useRef<string | null>(null);
  const points = useRef(0);
  const box = useRef({ width: 0, height: 0 });

  const responder = useMemo(() => {
    const finish = () => {
      // A tap leaves a dot; a stroke is kept as drawn.
      if (live.current) done.current = [...done.current, live.current.includes("L") ? live.current : `${live.current} L${live.current.slice(1)}`];
      live.current = null;
      setCurrent(null);
      setStrokes(done.current);
    };
    const at = (x: number, y: number) => `${Math.min(Math.max(x, 0), box.current.width).toFixed(1)} ${Math.min(Math.max(y, 0), box.current.height).toFixed(1)}`;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event) => {
        live.current = `M${at(event.nativeEvent.locationX, event.nativeEvent.locationY)}`;
        setCurrent(live.current);
      },
      onPanResponderMove: (event) => {
        if (!live.current || points.current >= MAX_SIGNATURE_POINTS) return;
        points.current++;
        live.current = `${live.current} L${at(event.nativeEvent.locationX, event.nativeEvent.locationY)}`;
        setCurrent(live.current);
      },
      onPanResponderRelease: finish,
      onPanResponderTerminate: finish,
    });
  }, []);

  const clear = () => {
    done.current = [];
    live.current = null;
    points.current = 0;
    setStrokes([]);
    setCurrent(null);
  };

  const measure = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    box.current = { width, height };
    setSize({ width, height });
  };

  const save = () => {
    const image = signatureImage(done.current, box.current.width, box.current.height);
    if (image) onDone(image);
  };

  const empty = strokes.length === 0 && !current;
  return (
    <Modal visible animationType="slide" onRequestClose={onCancel} statusBarTranslucent>
      <View accessibilityViewIsModal className="flex-1 bg-background" style={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12, paddingLeft: insets.left + 16, paddingRight: insets.right + 16 }}>
        <View className="gap-inline pb-item">
          <Text accessibilityRole="header" className="text-[20px] font-bold">
            {label}
          </Text>
          <Text className="text-[15px] text-muted-foreground">Sign inside the box with a finger, then tap Done.</Text>
        </View>
        <View
          accessibilityLabel={`${label}. Sign here with your finger.`}
          className="w-full flex-1 overflow-hidden rounded-control border border-dashed border-border"
          style={{ maxHeight: 420, backgroundColor: SIGNATURE_PAPER }}
          onLayout={measure}
          {...responder.panHandlers}
        >
          <View pointerEvents="none" style={{ flex: 1 }}>
            {size.width > 0 ? (
              <Svg width={size.width} height={size.height}>
                {strokes.map((d, index) => (
                  <Path key={index} d={d} stroke={SIGNATURE_INK} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                ))}
                {current ? <Path d={current} stroke={SIGNATURE_INK} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" fill="none" /> : null}
              </Svg>
            ) : null}
            {/* The line to sign on. */}
            <View className="absolute left-[24px] right-[24px]" style={{ bottom: "28%", borderBottomWidth: 1, borderBottomColor: SIGNATURE_INK, opacity: 0.2 }} />
            {empty ? (
              <View className="absolute inset-0 items-center justify-center">
                <Text className="text-[17px]" style={{ color: SIGNATURE_INK, opacity: 0.55 }}>Sign here</Text>
              </View>
            ) : null}
          </View>
        </View>
        <View className="flex-row flex-wrap items-center justify-between gap-item pt-item">
          <View className="flex-row flex-wrap gap-item">
            <Button variant="ghost" onPress={onCancel}>
              Cancel
            </Button>
            <Button variant="tinted" disabled={empty} onPress={clear}>
              Clear
            </Button>
          </View>
          <Button disabled={strokes.length === 0} onPress={save} accessibilityLabel={`Done signing: ${label}`}>
            Done
          </Button>
        </View>
      </View>
    </Modal>
  );
}
