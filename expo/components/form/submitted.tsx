// What a form drawn as its web version shows once it is finalized: the web's submitted screen, in the form's own
// colours, with the answers and figures that sum it up. Until the server has the form it says so, and offers to send.
import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { factsOf, measure, type FormDesign } from "@/lib/forms/design";
import type { FormGroup } from "@/lib/forms/logic";
import type { FormTheme } from "@/lib/forms/look";
import type { Responses } from "@/lib/forms/skipLogic";
import { symbolProps } from "@/lib/symbols";

import { pictureOf } from "./design";
import { FormLookProvider, useFormColors, useLookFor } from "./look";

interface Props {
  name: string;
  design: FormDesign;
  theme: FormTheme | null | undefined;
  groups: FormGroup[];
  answers: Responses;
  /** True once the server has the form. */
  sent: boolean;
  sending: boolean;
  /** Why the last try to send did not get through. */
  problem: string | null;
  onSend: () => void;
  onAgain: () => void;
  onDone: () => void;
}

export function SubmittedScreen({ theme, ...props }: Props) {
  const look = useLookFor(theme);
  return (
    <FormLookProvider look={look}>
      <Body {...props} />
    </FormLookProvider>
  );
}

function Body({ name, design, groups, answers, sent, sending, problem, onSend, onAgain, onDone }: Omit<Props, "theme">) {
  const c = useFormColors();
  const insets = useSafeAreaInsets();
  const done = design.done;
  const color = done?.color ?? c.primary;
  const watermark = pictureOf(design.watermark);
  const facts = factsOf(done, groups, answers);
  const items = done?.items ?? [];
  const finish = design.finishColor ? { backgroundColor: design.finishColor } : undefined;
  return (
    <View className="flex-1 bg-background">
      {watermark ? <Image source={watermark} contentFit="cover" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: 0.08 }} accessible={false} /> : null}
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingHorizontal: 20, paddingVertical: 24, gap: 16, width: "100%", maxWidth: 640, alignSelf: "center" }}>
        <View className="items-center gap-item">
          <View className="h-[88px] w-[88px] items-center justify-center rounded-full" style={{ backgroundColor: sent ? (done?.tint ?? c.muted) : c.muted }}>
            <SymbolView {...(sent ? symbolProps("checkmark.circle.fill") : symbolProps("tray.full.fill", { android: "inbox" }))} size={46} tintColor={sent ? color : c.primary} />
          </View>
          <Text accessibilityRole="header" className="text-center text-[26px] font-bold leading-[32px]">
            {sent ? (done?.title ?? "Submitted") : "Saved in Ready to send"}
          </Text>
          <Text className="text-center text-[15px] font-semibold" style={{ color: c.mutedForeground }}>
            {design.header.title || name}
          </Text>
          <Text accessibilityLiveRegion="polite" className={!sent && problem ? "text-center text-[15px] leading-[21px] text-destructive" : "text-center text-[15px] leading-[21px] text-muted-foreground"}>
            {sent ? (done?.message ?? "The server has this form.") : (problem ?? "It is kept on this phone. Send it now, or select it in Ready to send and send it when you are online.")}
          </Text>
        </View>
        {facts.length ? (
          <View className="rounded-[16px] border border-border bg-card px-inset">
            {facts.map((fact, at) => (
              <View key={fact.label} className={at < facts.length - 1 ? "flex-row items-start gap-item border-b border-border py-item" : "flex-row items-start gap-item py-item"}>
                <Text className="flex-1 text-[14px] text-muted-foreground">{fact.label}</Text>
                <Text className="flex-1 text-right text-[14px] font-semibold">{fact.answer}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {items.length ? (
          <View className="flex-row flex-wrap gap-stack">
            {items.map((item) => {
              const figure = measure(item.measure, answers);
              return (
                <View key={item.label} className="flex-1 items-center rounded-[14px] border border-border bg-card p-item" style={{ minWidth: items.length === 4 ? "45%" : 96 }}>
                  <Text className="text-[20px] font-bold" style={{ color: item.color ?? color, fontVariant: ["tabular-nums"] }}>
                    {figure.percent ? `${figure.value}%` : figure.value.toLocaleString()}
                  </Text>
                  <Text className="text-center text-[11px] text-muted-foreground">{item.label}</Text>
                </View>
              );
            })}
          </View>
        ) : null}
      </ScrollView>
      <View className="gap-item border-t-hairline border-border bg-background px-margin pt-item" style={{ paddingBottom: insets.bottom + 16 }}>
        <View className="gap-item" style={{ width: "100%", maxWidth: 640, alignSelf: "center" }}>
          {sent ? null : (
            <Button disabled={sending} onPress={onSend} style={finish}>
              {sending ? "Sending…" : "Send now"}
            </Button>
          )}
          <Button variant={sent ? "default" : "tinted"} disabled={sending} onPress={onAgain} style={sent ? finish : undefined}>
            {done?.again ?? "Fill in another"}
          </Button>
          <Button variant="ghost" disabled={sending} onPress={onDone}>
            Done
          </Button>
        </View>
      </View>
    </View>
  );
}
