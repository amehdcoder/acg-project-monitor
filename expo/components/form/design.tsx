// Draws a form the way its web filler does: the header band with its logos and picture, the steps, section
// headings, coloured choice buttons, tables of number boxes and the figures worked out as the person types.
// What to draw comes with the form (lib/forms/design.ts); the pictures are carried by the app.
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { SymbolView } from "expo-symbols";
import type { AndroidSymbol, SFSymbol } from "expo-symbols";
import { useEffect, useRef } from "react";
import { Pressable, ScrollView, Switch, TextInput, View } from "react-native";
import type { ScrollViewInstance } from "react-native";

import { Text } from "@/components/ui/Text";
import { bandOf, iconNames, measure, switchIsOn, type Arms, type FormDesign, type Measure, type Page, type SectionDesign, type Widget } from "@/lib/forms/design";
import { plainText, type FormGroup, type FormOption, type FormQuestion } from "@/lib/forms/logic";
import { isLight, mix } from "@/lib/forms/look";
import type { Responses } from "@/lib/forms/skipLogic";
import { tick } from "@/lib/haptics";
import { symbolProps } from "@/lib/symbols";

import { useFormColors } from "./look";

/* eslint-disable @typescript-eslint/no-require-imports */
const PICTURES: Record<string, number> = {
  bloomberg: require("../../assets/special/bloomberg.png"),
  hands: require("../../assets/special/hands.png"),
  coat: require("../../assets/special/coat-of-arms.png"),
  sarmaan: require("../../assets/special/sarmaan-hero.jpg"),
  eye: require("../../assets/special/eye-hero.jpg"),
  irf: require("../../assets/special/irf-bg.jpg"),
  // The Geospatial Microplanning form's section pictures (the web's microplanArtwork).
  "microplan-campaign": require("../../assets/special/microplan-campaign.jpg"),
  "microplan-admin": require("../../assets/special/microplan-admin.jpg"),
  "microplan-flhf": require("../../assets/special/microplan-flhf.jpg"),
  "microplan-community": require("../../assets/special/microplan-community.jpg"),
  "microplan-settlement": require("../../assets/special/microplan-settlement.jpg"),
  "microplan-terrain": require("../../assets/special/microplan-terrain.jpg"),
  "microplan-population": require("../../assets/special/microplan-population.jpg"),
  "microplan-disability": require("../../assets/special/microplan-disability.jpg"),
  "microplan-trachoma": require("../../assets/special/microplan-trachoma.jpg"),
  "microplan-cdd": require("../../assets/special/microplan-cdd.jpg"),
  "microplan-notes": require("../../assets/special/microplan-notes.jpg"),
};
/* eslint-enable @typescript-eslint/no-require-imports */

export const pictureOf = (name: string | null | undefined): number | null => (name ? (PICTURES[name] ?? null) : null);

const inkOn = (color: string): string => (isLight(color.slice(0, 7)) ? "#0f172a" : "#ffffff");
const tabular = { fontVariant: ["tabular-nums" as const] };

export function DesignIcon({ icon, size, color }: { icon: string | null | undefined; size: number; color: string }) {
  const names = iconNames(icon);
  if (!names) return null;
  return <SymbolView {...symbolProps(names.ios as SFSymbol, { android: names.android as AndroidSymbol })} size={size} tintColor={color} />;
}

// ---------- header band and steps ----------

function Stepper({ design, pages, index, onGo }: { design: FormDesign; pages: Page[]; index: number; onGo: (to: number) => void }) {
  const s = design.stepper;
  const ink = design.header.ink;
  if (s.kind === "numbered") {
    return (
      <View className="flex-row items-start">
        {pages.map((page, at) => {
          const done = at < index;
          const active = at === index;
          const fill = done ? s.done : active ? s.active : s.idle;
          return (
            <View key={`${at}`} className="flex-1 items-center">
              {/* The line to the next step runs from this circle's edge to the next one's. */}
              {at < pages.length - 1 ? <View style={{ position: "absolute", top: 15, left: "50%", right: "-50%", marginHorizontal: 22, height: 2, backgroundColor: done ? s.done : s.idle }} /> : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Step ${at + 1} of ${pages.length}: ${page.label}${active ? ", current" : done ? ", done" : ""}`}
                // Only a step already passed opens from here: going forward checks the answers first.
                disabled={!done}
                onPress={() => onGo(at)}
                hitSlop={8}
                className="items-center"
                style={{ minWidth: 44, minHeight: 44 }}
              >
                <View className="h-[32px] w-[32px] items-center justify-center rounded-full" style={{ backgroundColor: fill }}>
                  {done ? <SymbolView {...symbolProps("checkmark")} size={16} tintColor={s.doneInk} /> : <Text className="text-[14px] font-bold" style={{ color: active ? s.activeInk : s.idleInk }}>{at + 1}</Text>}
                </View>
                <Text className="mt-[4px] px-[2px] text-center text-[11px]" style={{ color: ink, opacity: active ? 1 : 0.65 }}>
                  {page.label}
                </Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    );
  }
  if (s.kind === "chips") {
    // Screens that follow each other under one name (the items of a repeated section) share one chip.
    const runs: { label: string; icon: string | null; from: number; to: number }[] = [];
    pages.forEach((page, at) => {
      const run = runs[runs.length - 1];
      if (run && run.label === page.label) run.to = at;
      else runs.push({ label: page.label, icon: page.icon, from: at, to: at });
    });
    if (s.shape === "icons") return <IconSteps design={design} runs={runs} index={index} onGo={onGo} />;
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingRight: 8 }}>
        {runs.map((run, at) => {
          const done = run.to < index;
          const active = index >= run.from && index <= run.to;
          const color = active ? s.activeInk : done ? s.doneInk : s.idleInk;
          return (
            <Pressable
              key={`${at}`}
              accessibilityRole="button"
              accessibilityLabel={`Step ${at + 1} of ${runs.length}: ${run.label}${active ? ", current" : ""}`}
              disabled={!done}
              onPress={() => onGo(run.from)}
              className="min-h-[44px] flex-row items-center gap-[6px] rounded-full border px-[12px]"
              style={{ backgroundColor: active ? s.active : done ? s.done : s.idle, borderColor: active ? s.active : "#ffffff33" }}
            >
              {done ? <SymbolView {...symbolProps("checkmark")} size={13} tintColor={color} /> : <DesignIcon icon={run.icon} size={13} color={color} />}
              <Text className="text-[12px] font-semibold" style={{ color }}>
                {at + 1}. {run.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    );
  }
  const page = pages[index];
  return (
    <View className="gap-[8px]">
      <View className="flex-row items-center justify-between gap-item">
        <Text className="flex-1 text-[13px] font-semibold" style={{ color: s.activeInk }}>
          {page?.label}
        </Text>
        <Text className="text-[12px] font-semibold" style={[{ color: s.idleInk }, tabular]}>
          Section {index + 1} of {pages.length}
        </Text>
      </View>
      <View className="flex-row gap-[6px]">
        {pages.map((_, at) => (
          <View key={`${at}`} className="h-[6px] flex-1 rounded-full" style={{ backgroundColor: at <= index ? s.done : s.idle }} />
        ))}
      </View>
    </View>
  );
}

const STEP_WIDTH = 76;

/** The web's step track: a round icon over each step's number and name, the open one filled, scrolled into view. */
function IconSteps({ design, runs, index, onGo }: { design: FormDesign; runs: { label: string; icon: string | null; from: number; to: number }[]; index: number; onGo: (to: number) => void }) {
  const s = design.stepper;
  const track = useRef<ScrollViewInstance>(null);
  const current = Math.max(0, runs.findIndex((run) => index >= run.from && index <= run.to));
  useEffect(() => {
    track.current?.scrollTo({ x: Math.max(0, (current - 1.5) * STEP_WIDTH), animated: true });
  }, [current]);
  return (
    <ScrollView ref={track} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingRight: 8 }}>
      {runs.map((run, at) => {
        const done = run.to < index;
        const active = at === current;
        const color = active ? s.activeInk : done ? s.doneInk : s.idleInk;
        return (
          <Pressable
            key={`${at}`}
            accessibilityRole="button"
            accessibilityLabel={`Step ${at + 1} of ${runs.length}: ${run.label}${active ? ", current" : done ? ", done" : ""}`}
            // Only a step already passed opens from here: going forward checks the answers first.
            disabled={!done}
            onPress={() => onGo(run.from)}
            className="items-center gap-[4px] py-[4px]"
            style={{ width: STEP_WIDTH, minHeight: 56 }}
          >
            <View className="h-[32px] w-[32px] items-center justify-center rounded-full" style={{ backgroundColor: active ? s.active : done ? s.done : s.idle }}>
              {done ? <SymbolView {...symbolProps("checkmark")} size={15} tintColor={color} /> : <DesignIcon icon={run.icon} size={16} color={color} />}
            </View>
            <Text numberOfLines={1} className={active ? "text-[11px] font-bold" : "text-[11px]"} style={{ color: design.header.ink, opacity: active ? 1 : 0.6 }}>
              {at + 1} {run.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** The web form's header: its gradient, logos, picture, titles and steps. It scrolls away with the page. */
export function FormBand({ design, pages, index, onGo }: { design: FormDesign; pages: Page[]; index: number; onGo: (to: number) => void }) {
  const h = design.header;
  const picture = pictureOf(h.image);
  const left = pictureOf(h.leftLogo);
  const right = pictureOf(h.rightLogo);
  const light = isLight(h.from);
  const segments = design.stepper.kind === "segments";
  return (
    <View>
      <View className="overflow-hidden">
        <LinearGradient colors={[h.from, h.to]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
        {picture && h.imageMode !== "card" ? (
          <>
            <Image source={picture} contentFit="cover" contentPosition="right" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: 0.35 }} accessible={false} />
            <LinearGradient colors={[h.from, `${h.from}e6`, `${h.from}4d`]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
          </>
        ) : null}
        <View className="gap-inset px-margin pb-inset pt-inset" style={{ width: "100%", maxWidth: 640, alignSelf: "center" }}>
          {picture && h.imageMode === "card" ? (
            <View className="self-center overflow-hidden rounded-[16px]" style={{ width: "100%", maxWidth: 320, aspectRatio: 4 / 3, backgroundColor: "#ffffff99" }}>
              <Image source={picture} contentFit="cover" style={{ width: "100%", height: "100%" }} accessibilityLabel={h.title} />
            </View>
          ) : null}
          <View className="flex-row items-center gap-item">
            {left ? <Image source={left} contentFit="contain" style={{ width: 36, height: 36, borderRadius: 6 }} accessible={false} /> : null}
            {h.icon && !left ? (
              design.stepper.shape === "icons" ? (
                // The web's round badge in the form's own colour.
                <View className="h-[40px] w-[40px] items-center justify-center rounded-full" style={{ backgroundColor: design.stepper.active }}>
                  <DesignIcon icon={h.icon} size={20} color={design.stepper.activeInk} />
                </View>
              ) : (
              <View className="h-[44px] w-[44px] items-center justify-center rounded-[12px]" style={{ backgroundColor: light ? "#ffffffb3" : "#ffffff1f" }}>
                <DesignIcon icon={h.icon} size={22} color={h.imageMode === "card" ? h.accent : h.ink} />
              </View>
              )
            ) : null}
            <View className="flex-1 gap-[2px]">
              {h.eyebrow ? (
                <Text className="text-[11px] font-bold uppercase" style={{ color: h.accent, letterSpacing: 1.2 }}>
                  {h.eyebrow}
                </Text>
              ) : null}
              <Text accessibilityRole="header" className="text-[20px] font-extrabold leading-[25px]" style={{ color: h.ink }}>
                {h.title}
              </Text>
              {h.subtitle ? (
                <Text className="text-[13px] font-semibold leading-[18px]" style={{ color: h.accent }}>
                  {h.subtitle}
                </Text>
              ) : null}
              {h.caption ? (
                <Text className="text-[12px]" style={{ color: h.ink, opacity: 0.7 }}>
                  {h.caption}
                </Text>
              ) : null}
            </View>
            {right ? <Image source={right} contentFit="contain" style={{ width: 36, height: 36, borderRadius: 6 }} accessible={false} /> : null}
          </View>
          {segments ? null : <Stepper design={design} pages={pages} index={index} onGo={onGo} />}
        </View>
      </View>
      {segments ? (
        <View className="border-b border-border bg-card px-margin py-item">
          <View style={{ width: "100%", maxWidth: 640, alignSelf: "center" }}>
            <Stepper design={design} pages={pages} index={index} onGo={onGo} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

// ---------- the switch between two sets of figures ----------

interface ArmSwitchProps {
  arms: Arms;
  held: boolean;
  /** The set being entered. */
  open: string | null;
  answers: Responses;
  keyOf: (id: string) => string;
  onHeld: (held: boolean) => void;
  onOpen: (side: string) => void;
  /** The question asked while both sets are recorded (the outreach community), when the form has one. */
  detail: FormQuestion | null;
  onDetail: (text: string) => void;
  problem: string | undefined;
}

/** The web's facility and outreach switch: a tick turns the second set on, and two buttons pick the one being entered. */
export function ArmSwitch({ arms, held, open, answers, keyOf, onHeld, onOpen, detail, onDetail, problem }: ArmSwitchProps) {
  const c = useFormColors();
  const current = arms.sides.find((side) => side.key === open) ?? arms.sides[0];
  const second = arms.sides[1];
  const detailValue = detail ? answers[keyOf(detail.id)] : undefined;
  return (
    <View className="gap-stack rounded-[16px] border border-border bg-card p-item">
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: held }}
        aria-checked={held}
        onPress={() => {
          tick();
          onHeld(!held);
        }}
        className="min-h-[44px] flex-row items-center gap-item px-[4px] active:opacity-80"
      >
        <SymbolView {...(held ? symbolProps("checkmark.square.fill", { android: "check_box" }) : symbolProps("square", { android: "check_box_outline_blank" }))} size={24} tintColor={held ? (second?.color ?? c.primary) : c.mutedForeground} />
        <Text className="flex-1 text-[15px] font-bold">{arms.label}</Text>
      </Pressable>
      {held ? (
        <View accessibilityRole="radiogroup" accessibilityLabel="Figures being entered" className="flex-row gap-stack">
          {arms.sides.map((side) => {
            const on = side.key === current?.key;
            const entries = side.count ? measure(side.count, answers, keyOf).value : null;
            return (
              <Pressable
                key={side.key}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                aria-checked={on}
                accessibilityLabel={entries === null ? side.label : `${side.label}, ${entries} ${entries === 1 ? "entry" : "entries"}`}
                onPress={() => {
                  tick();
                  onOpen(side.key);
                }}
                className="min-h-[60px] flex-1 flex-row items-center gap-stack rounded-[14px] border-2 px-[10px] py-[8px] active:opacity-80"
                style={{ borderColor: on ? side.color : c.border, backgroundColor: on ? side.color : "transparent" }}
              >
                <DesignIcon icon={side.icon} size={20} color={on ? "#ffffff" : side.color} />
                <View className="flex-1">
                  <Text className="text-[13px] font-extrabold leading-[17px]" style={{ color: on ? "#ffffff" : c.foreground }}>
                    {side.label}
                  </Text>
                  {entries === null ? null : (
                    <Text className="text-[11px]" style={[{ color: on ? "#ffffffd9" : c.mutedForeground }, tabular]}>
                      {entries} {entries === 1 ? "entry" : "entries"}
                    </Text>
                  )}
                </View>
                {on ? <View className="h-[10px] w-[10px] rounded-full" style={{ position: "absolute", top: 8, right: 8, backgroundColor: "#f5b800" }} /> : null}
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Text className="px-[4px] text-[13px] leading-[18px] text-muted-foreground">{arms.hint}</Text>
      )}
      {held && detail && second ? (
        <View className="gap-[6px] rounded-[14px] border-2 p-item" style={{ borderColor: problem ? c.destructive : `${second.color.slice(0, 7)}66`, backgroundColor: `${second.color.slice(0, 7)}0d` }}>
          <View className="flex-row items-center gap-stack">
            <DesignIcon icon={second.icon} size={16} color={second.color} />
            <Text className="flex-1 text-[14px] font-bold">
              {plainText(detail.label)}
              {detail.required ? <Text className="text-destructive"> *</Text> : null}
            </Text>
          </View>
          <TextInput
            accessibilityLabel={plainText(detail.label)}
            value={detailValue === undefined || detailValue === null ? "" : String(detailValue)}
            onChangeText={(text) => onDetail(text.slice(0, 200))}
            placeholder={detail.hint ? plainText(detail.hint) : undefined}
            placeholderTextColor={c.mutedForeground}
            style={{ minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: problem ? c.destructive : c.border, backgroundColor: c.input, color: c.foreground, fontSize: 16, paddingHorizontal: 12, paddingVertical: 10 }}
          />
          {problem ? (
            <Text accessibilityLiveRegion="polite" className="text-[13px] text-destructive">
              {problem}
            </Text>
          ) : null}
        </View>
      ) : null}
      {held && current ? (
        <Text accessibilityLiveRegion="polite" className="px-[4px] text-[12px] font-bold" style={{ color: current.color }}>
          Now entering: {current.label} · {arms.note}
        </Text>
      ) : null}
    </View>
  );
}

// ---------- section heading ----------

/** A section's heading as the web draws it, with its running score where it has one. */
export function SectionHead({ group, design, answers, keyOf }: { group: FormGroup; design: SectionDesign | null | undefined; answers: Responses; keyOf: (id: string) => string }) {
  const c = useFormColors();
  const color = design?.color ?? c.primary;
  const figure = design?.score ? measure(design.score, answers, keyOf) : null;
  const pill = figure ? (
    <View className="rounded-full px-[8px] py-[2px]" style={{ backgroundColor: "#dcfce7" }}>
      <Text className="text-[12px] font-semibold" style={[{ color: "#15803d" }, tabular]}>
        {figure.score} / {figure.max}
      </Text>
    </View>
  ) : null;
  const title = plainText(group.label);
  const picture = pictureOf(design?.image);
  if (design && picture) {
    // The web's illustrated heading: the picture on the left fading into the card, then the numbered title.
    return (
      <View style={{ minHeight: 96, justifyContent: "center" }}>
        <Image source={picture} contentFit="cover" style={{ position: "absolute", top: 0, bottom: 0, left: 0, width: "46%" }} accessible={false} />
        <LinearGradient colors={[`${c.card}00`, `${c.card}38`, `${c.card}fa`, c.card]} locations={[0, 0.2, 0.42, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }} />
        <View className="flex-row items-start gap-[9px] py-[12px] pr-[12px]" style={{ marginLeft: "31%" }}>
          <View className="h-[30px] w-[30px] items-center justify-center rounded-full" style={{ backgroundColor: color }}>
            {design.badge ? (
              <Text className="text-[15px] font-bold" style={[{ color: "#ffffff" }, tabular]}>
                {design.badge}
              </Text>
            ) : (
              <DesignIcon icon={design.icon} size={15} color="#ffffff" />
            )}
          </View>
          <View className="flex-1 gap-[3px]">
            <Text accessibilityRole="header" className="text-[16px] font-bold leading-[20px]">
              {title}
            </Text>
            {design.subtitle ? <Text className="text-[13px] leading-[18px] text-muted-foreground">{design.subtitle}</Text> : null}
          </View>
        </View>
      </View>
    );
  }
  if (design?.style === "badge") {
    return (
      <View className="flex-row items-center gap-[10px] rounded-[12px] px-[12px] py-[8px]" style={{ backgroundColor: design.tint ?? mix(c.card, color, 0.12) }}>
        <View className="h-[28px] w-[28px] items-center justify-center rounded-full" style={{ backgroundColor: color }}>
          {design.icon ? <DesignIcon icon={design.icon} size={15} color="#ffffff" /> : <Text className="text-[14px] font-extrabold" style={{ color: "#ffffff" }}>{design.badge}</Text>}
        </View>
        <Text accessibilityRole="header" className="flex-1 text-[14px] font-extrabold uppercase" style={{ color, letterSpacing: 0.4 }}>
          {title.replace(/^[A-Z]\.\s*/, "")}
          {design.subtitle ? <Text className="text-[11px] font-semibold normal-case" style={{ color, opacity: 0.7 }}>{`  (${design.subtitle})`}</Text> : null}
        </Text>
        {pill}
      </View>
    );
  }
  if (design?.style === "panel") {
    return (
      <View className="flex-row items-start gap-item">
        {design.icon ? (
          <View className="h-[32px] w-[32px] items-center justify-center rounded-[8px]" style={{ backgroundColor: `${color.slice(0, 7)}1f` }}>
            <DesignIcon icon={design.icon} size={16} color={color} />
          </View>
        ) : null}
        <View className="flex-1 gap-[2px]">
          <Text accessibilityRole="header" className="text-[15px] font-bold" style={{ color }}>
            {design.badge ? `${design.badge}. ${title}` : title}
          </Text>
          {design.subtitle ? <Text className="text-[12px] text-muted-foreground">{design.subtitle}</Text> : null}
        </View>
        {pill}
      </View>
    );
  }
  return (
    <View className="flex-row items-center gap-stack">
      <DesignIcon icon={design?.icon} size={20} color={color} />
      <Text accessibilityRole="header" className="flex-1 text-[14px] font-bold uppercase" style={{ color, letterSpacing: 0.5 }}>
        {title}
      </Text>
      {pill}
    </View>
  );
}

// ---------- choices drawn in the page ----------

const chosenOf = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : value === undefined || value === null || value === "" ? [] : [String(value)]);

/** A short choice as the web's row of buttons: the picked one fills with its colour. */
export function ButtonsChoice({ question, options, value, onChange }: { question: FormQuestion; options: FormOption[]; value: unknown; onChange: (value: unknown) => void }) {
  const c = useFormColors();
  const picked = chosenOf(value)[0];
  const columns = Math.max(1, Math.min(question.columns ?? options.length, options.length));
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={plainText(question.label)} className="flex-row flex-wrap gap-stack">
      {options.map((option) => {
        const on = picked === option.value;
        const tone = option.tone ?? c.primary;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            aria-checked={on}
            onPress={() => {
              tick();
              // Tapping the picked answer again clears it, so a slip can be undone.
              onChange(on ? "" : option.value);
            }}
            className="min-h-[44px] items-center justify-center rounded-[10px] border-2 px-[10px] py-[8px] active:opacity-80"
            style={{ flexGrow: 1, flexBasis: columns === 1 ? "100%" : `${Math.floor(100 / columns) - 3}%`, borderColor: on ? tone : c.border, backgroundColor: on ? tone : "transparent" }}
          >
            <Text className="text-center text-[14px] font-semibold" style={{ color: on ? inkOn(tone) : c.foreground }}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A short tick list as the web's chips. */
export function ChipsChoice({ question, options, value, onChange }: { question: FormQuestion; options: FormOption[]; value: unknown; onChange: (value: unknown) => void }) {
  const c = useFormColors();
  const chosen = chosenOf(value);
  const tone = question.tone ?? c.primary;
  return (
    <View accessibilityLabel={plainText(question.label)} className="flex-row flex-wrap gap-stack">
      {options.map((option) => {
        const on = chosen.includes(option.value);
        return (
          <Pressable
            key={option.value}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            aria-checked={on}
            onPress={() => {
              tick();
              onChange(on ? chosen.filter((item) => item !== option.value) : [...chosen, option.value]);
            }}
            className="min-h-[44px] flex-row items-center gap-[6px] rounded-[12px] border px-[12px] py-[8px] active:opacity-80"
            style={{ borderColor: on ? tone : c.border, backgroundColor: on ? tone : "transparent" }}
          >
            {on ? <SymbolView {...symbolProps("checkmark.circle")} size={15} tintColor={inkOn(tone)} /> : null}
            <Text className="text-[13px] font-semibold" style={{ color: on ? inkOn(tone) : c.mutedForeground, flexShrink: 1 }}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A yes/no the web draws as a switch: on is "yes", off is "no". */
export function SwitchChoice({ question, value, onChange }: { question: FormQuestion; value: unknown; onChange: (value: unknown) => void }) {
  const c = useFormColors();
  return (
    <View className="min-h-[52px] flex-row items-center justify-between gap-item rounded-[10px] border border-border px-inset py-stack">
      <Text className="flex-1 text-[16px] font-semibold">{plainText(question.label)}</Text>
      <Switch accessibilityLabel={plainText(question.label)} value={switchIsOn(value)} onValueChange={(on) => onChange(on ? "yes" : "no")} trackColor={{ true: c.primary, false: c.border }} />
    </View>
  );
}

/** A yes/no the web draws as a switch that starts off: on only once it is turned on. */
export function ToggleChoice({ question, value, onChange }: { question: FormQuestion; value: unknown; onChange: (value: unknown) => void }) {
  const c = useFormColors();
  return (
    <View className="min-h-[52px] flex-row items-center gap-item py-[4px]">
      <Switch accessibilityLabel={plainText(question.label)} value={value === "yes"} onValueChange={(on) => onChange(on ? "yes" : "no")} trackColor={{ true: c.primary, false: c.border }} />
      <Text className="flex-1 text-[15px] font-medium">{plainText(question.label)}</Text>
    </View>
  );
}

/** The small heading inside a section, as above the web's banking boxes: a line, an icon and the words. */
export function SubHeading({ question }: { question: FormQuestion }) {
  const c = useFormColors();
  const [title, aside] = plainText(question.label).split(" · ");
  return (
    <View className="flex-row items-center gap-[8px] border-t border-border pt-item">
      <DesignIcon icon={question.icon} size={16} color={c.primary} />
      <Text accessibilityRole="header" className="flex-1 text-[14px] font-semibold">
        {title}
        {aside ? <Text className="text-[14px] font-normal text-muted-foreground"> · {aside}</Text> : null}
      </Text>
    </View>
  );
}

/** A value the form worked out itself: shown, never typed, with what it was worked out from. */
export function DerivedValue({ question, value }: { question: FormQuestion; value: number | null }) {
  const shown = value === null ? "" : value.toLocaleString();
  const note = question.derive?.note;
  return (
    <View className="gap-[4px]">
      <View accessibilityLabel={`${plainText(question.label)}: ${shown || "nothing yet"}, worked out automatically`} className="min-h-[52px] flex-row items-center gap-item rounded-control border px-inset" style={{ backgroundColor: "#ecfdf5", borderColor: "#6ee7b7" }}>
        <Text className="flex-1 text-[17px] font-semibold" style={[{ color: "#065f46" }, tabular]}>
          {shown}
        </Text>
        {question.unit ? <Text className="text-[15px]" style={{ color: "#065f46" }}>{question.unit}</Text> : null}
        <SymbolView {...symbolProps("checkmark.circle.fill")} size={18} tintColor="#059669" />
      </View>
      {note && value !== null ? (
        <Text className="text-[12px]" style={{ color: "#047857" }}>
          {question.derive?.kind === "sum" ? `${note}: ${shown}` : note}
        </Text>
      ) : null}
    </View>
  );
}

/** A statement to tick, as the web's checkbox line. */
export function TickLine({ question, value, onChange, invalid }: { question: FormQuestion; value: unknown; onChange: (value: unknown) => void; invalid: boolean }) {
  const c = useFormColors();
  const on = value === true;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      aria-checked={on}
      onPress={() => {
        tick();
        onChange(!on);
      }}
      className="min-h-[52px] flex-row items-start gap-item rounded-[14px] border p-inset active:opacity-80"
      style={{ borderColor: invalid ? c.destructive : on ? c.primary : c.border, backgroundColor: on ? mix(c.card, c.primary, 0.1) : "transparent" }}
    >
      <SymbolView {...(on ? symbolProps("checkmark.square.fill", { android: "check_box" }) : symbolProps("square", { android: "check_box_outline_blank" }))} size={24} tintColor={on ? c.primary : c.mutedForeground} />
      <Text className="flex-1 text-[15px] leading-[21px]">
        {plainText(question.label)}
        {question.required ? <Text className="text-destructive"> *</Text> : null}
      </Text>
    </Pressable>
  );
}

/** A count the web shows as a large coloured figure in its own tile. */
export function KpiInput({ question, value, onChange, invalid }: { question: FormQuestion; value: unknown; onChange: (value: unknown) => void; invalid: boolean }) {
  const c = useFormColors();
  return (
    <View className="rounded-[16px] border bg-card p-item" style={{ borderColor: invalid ? c.destructive : c.border }}>
      <Text className="text-[12px] font-semibold text-muted-foreground">
        {plainText(question.label)}
        {question.required ? <Text className="text-destructive"> *</Text> : null}
      </Text>
      <TextInput
        accessibilityLabel={plainText(question.label)}
        value={value === undefined || value === null ? "" : String(value)}
        onChangeText={(text) => onChange(text.replace(/[^0-9]/g, ""))}
        keyboardType="number-pad"
        placeholder="0"
        placeholderTextColor={c.mutedForeground}
        style={[{ minHeight: 44, fontSize: 26, fontWeight: "800", color: question.tone ?? c.primary, padding: 0 }, tabular]}
      />
    </View>
  );
}

// ---------- tables, totals and scores ----------

export interface WidgetContext {
  answers: Responses;
  keyOf: (id: string) => string;
  /** The question a box answers, when it shows. */
  cell: (id: string) => FormQuestion | undefined;
  onCell: (question: FormQuestion, value: unknown) => void;
  /** What is wrong with a box, once problems are being shown. */
  problem: (id: string) => string | undefined;
}

const numberIn = (value: unknown): number => {
  const n = Number(String(value ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};

function Table({ widget, context }: { widget: Widget; context: WidgetContext }) {
  const c = useFormColors();
  const color = widget.color ?? c.primary;
  const columns = widget.columns ?? [];
  const rows = widget.rows ?? [];
  const read = (id: string) => numberIn(context.answers[context.keyOf(id)]);
  const columnTotals = columns.map((_, at) => rows.reduce((all, row) => all + (row.cells[at] ? read(row.cells[at]) : 0), 0));
  const grand = columnTotals.reduce((all, n) => all + n, 0);
  const problems = rows.flatMap((row) => row.cells.map((id) => context.problem(id))).filter((item): item is string => !!item);
  // The sexes keep the web's colours for their totals; other columns take the table's.
  const ink = (at: number) => columns[at]?.color ?? color;
  return (
    <View className="overflow-hidden rounded-[16px] border bg-card" style={{ borderColor: problems.length ? c.destructive : c.border }}>
      <View className="flex-row items-center justify-between gap-item px-inset py-[10px]" style={{ backgroundColor: widget.tint ?? mix(c.card, color, 0.1) }}>
        <Text accessibilityRole="header" className="flex-1 text-[14px] font-bold" style={{ color }}>
          {widget.title}
        </Text>
        <View className="rounded-full px-[10px] py-[3px]" style={{ backgroundColor: "#f5b80040" }}>
          <Text className="text-[12px] font-bold" style={[{ color: c.foreground }, tabular]}>
            {columns.length === 2 ? `${columns[0]?.label.charAt(0)} ${columnTotals[0]} · ${columns[1]?.label.charAt(0)} ${columnTotals[1]} · ${grand}` : `Total ${grand}`}
          </Text>
        </View>
      </View>
      <View className="flex-row items-end gap-[6px] border-b border-border px-[10px] py-[8px]">
        <View style={{ width: 76 }} />
        {columns.map((column, at) => (
          <Text key={column.label} className="flex-1 text-center text-[11px] font-bold uppercase" style={{ color: ink(at) }}>
            {column.label}
          </Text>
        ))}
        <Text className="w-[44px] text-center text-[11px] font-bold uppercase text-muted-foreground">Total</Text>
      </View>
      {rows.map((row) => (
        <View key={row.label} className="flex-row items-center gap-[6px] px-[10px] py-[5px]">
          <Text className="text-[13px] font-semibold" style={{ width: 76 }}>
            {row.label}
          </Text>
          {row.cells.map((id, at) => {
            const question = context.cell(id);
            const bad = !!context.problem(id);
            const value = context.answers[context.keyOf(id)];
            return (
              <TextInput
                key={id}
                accessibilityLabel={question ? plainText(question.label) : `${row.label} ${columns[at]?.label ?? ""}`}
                editable={!!question}
                value={value === undefined || value === null ? "" : String(value)}
                onChangeText={(text) => question && context.onCell(question, text.replace(/[^0-9]/g, ""))}
                keyboardType="number-pad"
                placeholder="0"
                placeholderTextColor={c.mutedForeground}
                selectTextOnFocus
                style={[
                  { flex: 1, minWidth: 0, width: 0, minHeight: 46, borderRadius: 10, borderWidth: bad ? 2 : 1, borderColor: bad ? c.destructive : c.border, backgroundColor: c.input, color: c.foreground, textAlign: "center", fontSize: 17, fontWeight: "600", paddingVertical: 8, paddingHorizontal: 4 },
                  tabular,
                ]}
              />
            );
          })}
          <Text className="w-[44px] text-center text-[15px] font-bold" style={tabular}>
            {row.cells.reduce((all, id) => all + read(id), 0)}
          </Text>
        </View>
      ))}
      <View className="mt-[4px] flex-row items-center gap-[6px] px-[10px] py-[10px]" style={{ backgroundColor: mix(c.card, c.foreground, 0.05) }}>
        <Text className="text-[14px] font-bold" style={{ width: 76 }}>
          Total
        </Text>
        {columnTotals.map((total, at) => (
          <Text key={`${at}`} className="flex-1 text-center text-[15px] font-bold" style={[{ color: ink(at) }, tabular]}>
            {total}
          </Text>
        ))}
        <Text className="w-[44px] text-center text-[15px] font-bold" style={[{ color: "#16a34a" }, tabular]}>
          {grand}
        </Text>
      </View>
      {problems.length ? (
        <Text accessibilityLiveRegion="polite" className="px-inset pb-[10px] text-[13px] text-destructive">
          {problems.length === 1 ? problems[0] : `${problems.length} boxes need attention: ${problems[0]}`}
        </Text>
      ) : null}
    </View>
  );
}

const shown = (m: Measure, context: WidgetContext): string => {
  const figure = measure(m, context.answers, context.keyOf);
  return figure.percent ? `${figure.value}%` : figure.value.toLocaleString();
};

/** Whatever a section shows besides its questions. */
export function WidgetView({ question, context }: { question: FormQuestion; context: WidgetContext }) {
  const c = useFormColors();
  const widget = question.widget;
  if (!widget) return null;
  if (widget.kind === "table") return <Table widget={widget} context={context} />;
  if (widget.kind === "banner") {
    const color = widget.color ?? c.primary;
    return (
      <View className="rounded-[10px] p-item" style={{ backgroundColor: widget.tint ?? mix(c.card, color, 0.1) }}>
        <Text className="text-[13px] leading-[18px]" style={{ color }}>
          {plainText(question.label)}
        </Text>
      </View>
    );
  }
  if (widget.kind === "heading") {
    const color = widget.color ?? c.primary;
    return (
      <LinearGradient colors={[color, mix(color, "#ffffff", 0.22)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 10 }}>
        <DesignIcon icon={widget.icon} size={18} color="#ffffff" />
        <Text accessibilityRole="header" className="flex-1 text-[15px] font-extrabold" style={{ color: "#ffffff" }}>
          {widget.title}
        </Text>
      </LinearGradient>
    );
  }
  if (widget.kind === "stats") {
    return (
      <View accessibilityLabel={plainText(question.label)} className="flex-row flex-wrap gap-stack">
        {(widget.items ?? []).map((item) => (
          <View key={item.label} className="min-w-[70px] flex-1 items-center rounded-[14px] border border-border bg-card p-item">
            <Text className="text-[19px] font-bold" style={[{ color: item.color ?? c.primary }, tabular]}>
              {shown(item.measure, context)}
            </Text>
            <Text className="text-center text-[11px] text-muted-foreground">{item.label}</Text>
          </View>
        ))}
      </View>
    );
  }
  if (widget.kind === "meter" && widget.measure) {
    const figure = measure(widget.measure, context.answers, context.keyOf);
    const band = bandOf(widget.bands, figure.value);
    const from = widget.tint ?? widget.color ?? c.primary;
    const to = widget.color ?? c.primary;
    return (
      <LinearGradient colors={[from, to]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 16, padding: 16 }}>
        <Text className="text-[12px] uppercase" style={{ color: "#ffffffb3", letterSpacing: 0.6 }}>
          {widget.title}
        </Text>
        <View className="mt-[4px] flex-row items-end justify-between gap-item">
          <Text accessibilityLiveRegion="polite" className="text-[36px] font-black leading-[40px]" style={[{ color: "#ffffff" }, tabular]}>
            {figure.value}%
          </Text>
          {band ? (
            <View className="rounded-full px-[12px] py-[4px]" style={{ backgroundColor: band.color }}>
              <Text className="text-[14px] font-bold" style={{ color: "#ffffff" }}>
                {band.label}
              </Text>
            </View>
          ) : null}
        </View>
        <View className="mt-[12px] h-[8px] overflow-hidden rounded-full" style={{ backgroundColor: "#ffffff33" }}>
          <View className="h-[8px] rounded-full" style={{ width: `${Math.min(100, figure.value)}%`, backgroundColor: band?.color ?? "#ffffff" }} />
        </View>
      </LinearGradient>
    );
  }
  if (widget.kind === "bars") {
    const color = widget.color ?? c.primary;
    return (
      <View className="gap-item rounded-[16px] border p-inset" style={{ backgroundColor: widget.tint ?? c.card, borderColor: `${color.slice(0, 7)}33` }}>
        {widget.title ? (
          <Text accessibilityRole="header" className="text-[14px] font-bold" style={{ color }}>
            {widget.title}
          </Text>
        ) : null}
        {(widget.items ?? []).map((item) => {
          const figure = measure(item.measure, context.answers, context.keyOf);
          const tone = item.color ?? color;
          const met = item.target !== null && item.target !== undefined ? figure.value >= item.target : null;
          return (
            <View key={item.label} className="gap-[4px]">
              <Text className="text-[12px] font-medium text-muted-foreground">{item.label}</Text>
              <View className="flex-row items-center gap-[6px]">
                <Text className="text-[20px] font-extrabold" style={[{ color: tone }, tabular]}>
                  {figure.value}%
                </Text>
                {met === null ? null : met ? (
                  <SymbolView {...symbolProps("checkmark.seal.fill", { android: "verified" })} size={16} tintColor="#22A55A" />
                ) : (
                  <SymbolView {...symbolProps("exclamationmark.triangle.fill", { android: "warning" })} size={14} tintColor="#F0A020" />
                )}
                {met === null ? null : <Text className="text-[12px] text-muted-foreground">{met ? "Target met" : `Target ${item.target}%`}</Text>}
              </View>
              <View className="h-[6px] overflow-hidden rounded-full" style={{ backgroundColor: mix(c.card, c.foreground, 0.1) }}>
                <View className="h-[6px] rounded-full" style={{ width: `${Math.min(100, figure.value)}%`, backgroundColor: tone }} />
              </View>
            </View>
          );
        })}
        {widget.note ? <Text className="text-[11px] text-muted-foreground">{widget.note}</Text> : null}
      </View>
    );
  }
  return null;
}
