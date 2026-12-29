import { useMemo, useRef, useState } from "react";
import { PanResponder, View, type LayoutChangeEvent } from "react-native";
import Svg, { Path } from "react-native-svg";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { MAX_SIGNATURE_POINTS, signatureImage } from "@/lib/special-core";
import { useThemeColors } from "@/lib/theme";

const HEIGHT = 180;

interface Props {
  label: string;
  /** The signature as the picture that is sent, or nothing when not signed yet. */
  value: string | null;
  onChange: (value: string | null) => void;
}

/** A box to sign in with a finger. The signature is kept as a small picture and sent with the form. */
export function SignatureField({ label, value, onChange }: Props) {
  const c = useThemeColors();
  const [strokes, setStrokes] = useState<string[]>([]);
  const [width, setWidth] = useState(0);
  const live = useRef<string[]>([]);
  const points = useRef(0);
  const size = useRef(0);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        // The page must not scroll away while the person is signing.
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (event) => {
          const { locationX, locationY } = event.nativeEvent;
          live.current = [...live.current, `M${locationX.toFixed(1)} ${locationY.toFixed(1)}`];
          setStrokes(live.current);
        },
        onPanResponderMove: (event) => {
          if (points.current >= MAX_SIGNATURE_POINTS) return;
          const { locationX, locationY } = event.nativeEvent;
          if (locationX < 0 || locationY < 0 || locationX > size.current || locationY > HEIGHT) return;
          const last = live.current.length - 1;
          if (last < 0) return;
          points.current++;
          live.current = live.current.map((stroke, index) => (index === last ? `${stroke} L${locationX.toFixed(1)} ${locationY.toFixed(1)}` : stroke));
          setStrokes(live.current);
        },
        onPanResponderRelease: () => onChange(signatureImage(live.current, size.current, HEIGHT)),
        onPanResponderTerminate: () => onChange(signatureImage(live.current, size.current, HEIGHT)),
      }),
    [onChange],
  );

  const clear = () => {
    live.current = [];
    points.current = 0;
    setStrokes([]);
    onChange(null);
  };

  const measure = (event: LayoutChangeEvent) => {
    size.current = event.nativeEvent.layout.width;
    setWidth(event.nativeEvent.layout.width);
  };

  // A signature made earlier (a reopened draft) is kept as its picture; it is shown as signed, and can be redone.
  const keptOnly = !!value && strokes.length === 0;

  return (
    <View className="gap-item">
      {keptOnly ? (
        <View className="min-h-[72px] items-center justify-center rounded-control border border-border bg-muted px-inset py-item">
          <Text className="text-center text-[15px]">Signed. Clear it to sign again.</Text>
        </View>
      ) : (
        <View
          accessibilityLabel={`${label}. Sign here with your finger.`}
          className="w-full overflow-hidden rounded-control border border-dashed border-border bg-card"
          style={{ height: HEIGHT }}
          onLayout={measure}
          {...responder.panHandlers}
        >
          <View pointerEvents="none" style={{ flex: 1 }}>
            {width > 0 ? (
              <Svg width={width} height={HEIGHT}>
                {strokes.map((d, index) => (
                  <Path key={index} d={d} stroke={c.foreground} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                ))}
              </Svg>
            ) : null}
            {strokes.length === 0 ? (
              <View className="absolute inset-0 items-center justify-center">
                <Text className="text-[15px] text-muted-foreground">Sign here</Text>
              </View>
            ) : null}
          </View>
        </View>
      )}
      <View className="flex-row">
        <Button variant="ghost" disabled={!value && strokes.length === 0} onPress={clear} accessibilityLabel={`Clear ${label}`}>
          Clear signature
        </Button>
      </View>
    </View>
  );
}
