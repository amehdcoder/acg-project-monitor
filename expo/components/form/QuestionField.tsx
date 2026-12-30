import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { DateField, Toggle } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { isSupported, mustAnswer, type FormOption, type FormQuestion, plainText } from "@/lib/forms/logic";
import { COORDS_NEEDED, degreesText, typedPosition } from "@/lib/forms/coords";
import { isLight, noteColors } from "@/lib/forms/look";
import { PhotoField } from "@/components/photo-field";
import { SignatureField } from "@/components/signature-field";
import type { Suggestion } from "@/lib/microplan-places";
import { isLocalPhoto } from "@/lib/photos-core";
import { capturePosition, describePosition, type Position } from "@/lib/location";
import { symbolProps } from "@/lib/symbols";
import { useAppColorScheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

import { ChoiceField } from "./ChoiceField";
import { ComboField } from "./ComboField";
import { ButtonsChoice, ChipsChoice, DerivedValue, KpiInput, SubHeading, SwitchChoice, TickLine, ToggleChoice, WidgetView, type WidgetContext } from "./design";
import { useFormColors, useFormLook } from "./look";

interface Props {
  question: FormQuestion;
  /** The choices on offer now; a cascading choice narrows them to its parent's answer. */
  options: FormOption[];
  value: unknown;
  onChange: (value: unknown) => void;
  problem?: string | undefined;
  /** The question's number in its section, shown in the badge as on the web form. */
  number?: number | undefined;
  /** True for a State, LGA or Ward question whose list waits on the question above it. */
  placeWaiting?: boolean | undefined;
  /** Set for a form drawn as its web version: the question sits in its section's card and takes the web's controls. */
  designed?: boolean | undefined;
  /** What a table, a total or a score among the questions is worked out from. */
  widgets?: WidgetContext | undefined;
  /** For a question the form works out itself: its value just now, or null while the person may type it. */
  derived?: number | null | undefined;
  /** The names to pick from for a typed answer drawn as "search or add". */
  suggestions?: Suggestion[] | undefined;
  /** Keeps a picked name, with whatever the list knows about it. */
  onPick?: ((suggestion: Suggestion) => void) | undefined;
}

// A drawing this version does not know is shown as the note it stands for.
const KNOWN_WIDGETS = new Set(["table", "stats", "meter", "bars", "banner", "heading"]);

// A box with a problem is outlined in red, as on the web form.
const INVALID = "border border-destructive";

const two = (n: number) => String(n).padStart(2, "0");
const toDay = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
const toTime = (date: Date) => `${two(date.getHours())}:${two(date.getMinutes())}`;

function fromDay(value: unknown): Date | null {
  const match = typeof value === "string" ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null;
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
}

function fromTime(value: unknown): Date | null {
  const match = typeof value === "string" ? /^(\d{1,2}):(\d{2})/.exec(value) : null;
  if (!match) return null;
  const date = new Date();
  date.setHours(Number(match[1]), Number(match[2]), 0, 0);
  return date;
}

function isPosition(value: unknown): value is Position {
  return !!value && typeof value === "object" && typeof (value as Position).lat === "number" && typeof (value as Position).lng === "number";
}

function LocationInput({ value, onChange, manual, label }: { value: unknown; onChange: (value: unknown) => void; manual?: boolean | undefined; label?: string | undefined }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // What is in the two boxes; it follows the answer whenever that changes from outside (a capture, a GRID3 fill, a cleared place).
  const [typed, setTyped] = useState(() => (isPosition(value) ? { lat: degreesText(value.lat), lng: degreesText(value.lng) } : { lat: "", lng: "" }));
  const mine = useRef<unknown>(value);
  useEffect(() => {
    if (mine.current === value) return;
    mine.current = value;
    setTyped(isPosition(value) ? { lat: degreesText(value.lat), lng: degreesText(value.lng) } : { lat: "", lng: "" });
  }, [value]);
  const capture = async () => {
    setBusy(true);
    setProblem(null);
    const result = await capturePosition();
    setBusy(false);
    if ("position" in result) onChange(result.position);
    else setProblem(result.problem);
  };
  const type = (next: { lat: string; lng: string }) => {
    setTyped(next);
    // Half a pair or a value off the globe is no answer: the entry cannot be finalized on it.
    const position = typedPosition(next.lat, next.lng) ?? undefined;
    mine.current = position;
    setProblem(position || (!next.lat.trim() && !next.lng.trim()) ? null : COORDS_NEEDED);
    onChange(position);
  };
  const source = isPosition(value) ? (value as { source?: unknown }).source : undefined;
  return (
    <View className="gap-stack">
      {manual ? (
        <View className="flex-row gap-item">
          <View className="flex-1 gap-1">
            <Text className="text-[13px] text-muted-foreground">Latitude</Text>
            <Input value={typed.lat} onChangeText={(lat) => type({ ...typed, lat })} keyboardType="numbers-and-punctuation" autoCorrect={false} placeholder="e.g. 12.002179" accessibilityLabel={`${label ?? "Location"} latitude`} />
          </View>
          <View className="flex-1 gap-1">
            <Text className="text-[13px] text-muted-foreground">Longitude</Text>
            <Input value={typed.lng} onChangeText={(lng) => type({ ...typed, lng })} keyboardType="numbers-and-punctuation" autoCorrect={false} placeholder="e.g. 8.591956" accessibilityLabel={`${label ?? "Location"} longitude`} />
          </View>
        </View>
      ) : null}
      {isPosition(value) && !(manual && source === "typed") ? <Text className="text-[17px]">{describePosition(value)}</Text> : null}
      {source === "grid3" ? <Text className="text-[13px] text-primary">Auto-populated from the GRID3 database. Capture again while you are there to replace it.</Text> : null}
      {source === "typed" ? <Text className="text-[13px] text-muted-foreground">Typed by hand. Capture the location while you are there for a measured position.</Text> : null}
      {problem ? <Text className="text-[15px] text-destructive">{problem}</Text> : null}
      <View className="flex-row flex-wrap items-center gap-item">
        <Button variant="tinted" disabled={busy} onPress={capture}>
          {isPosition(value) ? "Capture again" : "Capture my location"}
        </Button>
        {busy ? <ActivityIndicator /> : null}
      </View>
    </View>
  );
}

function Answer({ question, options, value, onChange, problem, placeWaiting, designed, suggestions, onPick }: Props) {
  const invalid = problem ? INVALID : undefined;
  // A name searched in a list or typed when it is not there, as the web form's "search or add" boxes.
  if (designed && question.appearance === "combo" && (question.type === "text" || question.type === "string")) {
    const text = typeof value === "string" ? value : "";
    return <ComboField label={plainText(question.label)} value={text} suggestions={suggestions ?? []} onText={onChange} onPick={onPick ?? ((item) => onChange(item.value))} invalid={!!problem} />;
  }
  if (!isSupported(question)) {
    return (
      <Text className="text-[15px] text-muted-foreground">
        This answer cannot be captured in the mobile app yet. You can send the form without it.
      </Text>
    );
  }
  switch (question.type) {
    case "select_one":
    case "select_multiple":
      // State, LGA and Ward open as drop-down lists from the national registry, each narrowed by the one above it.
      // An answer above that the registry does not know leaves nothing to list, so this one is typed instead.
      if (question.place && (options.length > 0 || placeWaiting)) {
        const above = question.place.level === "ward" ? "LGA" : "State";
        return <ChoiceField dropdown label={question.label} options={options} multiple={false} value={value} onChange={onChange} emptyText={`Choose the ${above} first.`} />;
      }
      // A place question whose list is kept by the web app has no choices stored with it: it is typed here.
      if (question.options.length === 0) {
        return <Input value={typeof value === "string" ? value : ""} onChangeText={onChange} className={invalid} placeholder="Type the name" autoCorrect={false} accessibilityLabel={question.label} />;
      }
      if (designed && question.appearance === "buttons") return <ButtonsChoice question={question} options={options} value={value} onChange={onChange} />;
      if (designed && question.appearance === "chips") return <ChipsChoice question={question} options={options} value={value} onChange={onChange} />;
      return <ChoiceField label={question.label} options={options} multiple={question.type === "select_multiple"} value={value} onChange={onChange} />;
    case "number":
    case "range": {
      // A number with no lowest value of its own starts at 0, as on the web form.
      const lowest = question.min ?? (question.type === "number" ? 0 : null);
      const limits =
        lowest !== null && question.max !== null
          ? `${lowest} to ${question.max}`
          : question.max !== null
            ? `${question.max} or less`
            : question.min !== null
              ? `${question.min} or more`
              : "";
      return (
        <View className="flex-row items-center gap-item">
          <Input
            className={cn("flex-1", invalid)}
            value={value === undefined || value === null ? "" : String(value)}
            // Typed text is kept as typed; the rules read "4,5" and "4.5" alike.
            onChangeText={(text) => onChange(text.replace(",", "."))}
            keyboardType={question.wholeNumber ? "number-pad" : "decimal-pad"}
            placeholder={limits}
            accessibilityLabel={question.label}
          />
          {question.unit ? <Text className="text-[17px] text-muted-foreground">{question.unit}</Text> : null}
        </View>
      );
    }
    case "date":
    case "datetime": {
      const date = fromDay(value);
      if (!date) {
        return (
          <View className="flex-row">
            <Button variant="tinted" onPress={() => onChange(toDay(new Date()))}>
              Choose a date
            </Button>
          </View>
        );
      }
      return (
        <View className="gap-stack">
          <DateField label="Date" value={date} onChange={(next) => onChange(toDay(next))} />
          {question.required ? null : (
            <View className="flex-row">
              <Button variant="ghost" onPress={() => onChange("")}>
                Clear date
              </Button>
            </View>
          )}
        </View>
      );
    }
    case "time": {
      const time = fromTime(value);
      if (!time) {
        return (
          <View className="flex-row">
            <Button variant="tinted" onPress={() => onChange(toTime(new Date()))}>
              Choose a time
            </Button>
          </View>
        );
      }
      return <DateField label="Time" mode="time" value={time} onChange={(next) => onChange(toTime(next))} />;
    }
    case "acknowledge":
      return <Toggle label="I acknowledge" value={value === true} onChange={onChange} />;
    case "geopoint":
      return <LocationInput value={value} onChange={onChange} manual={question.appearance === "manual"} label={plainText(question.label)} />;
    case "photo":
    case "image":
      // A picture: one this app adds to its own record forms, or a web form's own picture question. It is kept
      // on the phone and sent with the entry.
      return <PhotoField label={question.label} value={isLocalPhoto(value) ? value : null} onChange={onChange} />;
    case "signature":
    case "draw":
      return <SignatureField label={question.label} value={typeof value === "string" && value ? value : null} onChange={onChange} />;
    default: {
      const phone = /phone|mobile|telephone/i.test(question.name ?? "");
      // An answer the form allows digits only (an account number) gets the number keys.
      const digits = /^\^\[0-9\]\{(\d+)\}\$$/.exec(question.pattern ?? "");
      return (
        <Input
          value={typeof value === "string" ? value : value === undefined || value === null ? "" : String(value)}
          onChangeText={onChange}
          // Short answers stay on one line; anything that is not a plain text question gets room to write.
          multiline={question.type !== "text"}
          className={invalid}
          keyboardType={phone ? "phone-pad" : digits ? "number-pad" : "default"}
          maxLength={digits ? Number(digits[1]) : undefined}
          textContentType={phone ? "telephoneNumber" : "none"}
          placeholder="Your answer"
          accessibilityLabel={question.label}
        />
      );
    }
  }
}

/** A note: one of the web form's soft coloured cards, with its accent bar and spark. */
function Note({ question }: { question: FormQuestion }) {
  const look = useFormLook();
  const app = useAppColorScheme() === "dark";
  // On a form with its own look the note follows the form's surface, not the phone's setting.
  const colors = noteColors(question.id, look.colors ? !isLight(look.colors.background) : app);
  return (
    <View
      className="flex-row overflow-hidden rounded-control border"
      style={[{ backgroundColor: colors.background, borderColor: colors.accent }, look.radius === null ? null : { borderRadius: look.radius }]}
    >
      <View style={{ width: 6, backgroundColor: colors.accent }} />
      <View className="flex-1 flex-row items-start gap-item p-inset">
        <View className="h-[28px] w-[28px] items-center justify-center rounded-full" style={{ backgroundColor: colors.accent }}>
          <SymbolView {...symbolProps("sparkles")} size={16} tintColor={colors.background} />
        </View>
        <View className="flex-1 gap-inline pt-[3px]">
          <Text className="text-[15px] font-medium leading-[22px]" style={{ color: colors.ink }}>
            {plainText(question.label)}
          </Text>
          {question.hint ? (
            <Text className="text-[13px] leading-[18px]" style={{ color: colors.ink }}>
              {plainText(question.hint)}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}

/** One question in its own card: number badge, label with a red star when required, the answer, then any problem. */
export function QuestionField(props: Props) {
  const { question, problem, number } = props;
  const look = useFormLook();
  const c = useFormColors();
  if (props.designed && question.widget && props.widgets && KNOWN_WIDGETS.has(question.widget.kind)) return <WidgetView question={question} context={props.widgets} />;
  if (props.designed && question.type === "note" && question.appearance === "subheading") return <SubHeading question={question} />;
  if (question.type === "note") return <Note question={question} />;
  const trouble = problem ? (
    <View accessibilityLiveRegion="polite" className="flex-row items-start gap-inline">
      <View className="pt-[2px]">
        <SymbolView {...symbolProps("exclamationmark.circle", { android: "error" })} size={14} tintColor={c.destructive} />
      </View>
      <Text className="flex-1 text-[14px] text-destructive">{problem}</Text>
    </View>
  ) : null;
  // A value the form works out itself is shown, not typed, while it applies.
  const worked = !!question.derive && props.derived !== undefined && (props.derived !== null || question.derive.locked === true);
  if (props.designed) {
    // Controls that carry their own label, as on the web form.
    const own =
      question.appearance === "toggle" && question.type === "select_one" ? (
        <ToggleChoice question={question} value={props.value} onChange={props.onChange} />
      ) : question.type === "acknowledge" ? (
        <TickLine question={question} value={props.value} onChange={props.onChange} invalid={!!problem} />
      ) : question.appearance === "switch" && question.type === "select_one" ? (
        <SwitchChoice question={question} value={props.value} onChange={props.onChange} />
      ) : question.appearance === "kpi" && question.type === "number" ? (
        <KpiInput question={question} value={props.value} onChange={props.onChange} invalid={!!problem} />
      ) : null;
    if (own) {
      return (
        <View className="gap-inline">
          {own}
          {trouble}
        </View>
      );
    }
    return (
      <View className="gap-stack">
        <View className="gap-[2px]">
          <Text className="text-[15px] font-semibold leading-[21px]">
            {plainText(question.label)}
            {worked && question.derive?.kind === "distance" ? " — auto-computed ✓" : ""}
            {mustAnswer(question) ? <Text className="text-[15px] font-semibold text-destructive"> *</Text> : null}
          </Text>
          {question.hint && !worked ? <Text className="text-[13px] leading-[18px] text-muted-foreground">{plainText(question.hint)}</Text> : null}
        </View>
        {worked ? <DerivedValue question={question} value={props.derived ?? null} /> : <Answer {...props} />}
        {trouble}
      </View>
    );
  }
  return (
    <View
      className={cn("gap-item rounded-control border bg-card p-inset", problem ? "border-destructive" : "border-border")}
      style={look.radius === null ? undefined : { borderRadius: look.radius }}
    >
      <View className="flex-row items-start gap-stack">
        {number ? (
          <View className="h-[24px] min-w-[24px] items-center justify-center rounded-full bg-primary/10 px-[5px]">
            <Text className="text-[12px] font-medium text-primary" style={{ fontVariant: ["tabular-nums"] }}>
              {number}
            </Text>
          </View>
        ) : null}
        <View className="flex-1 gap-inline">
          <Text className="text-[17px] font-medium leading-[24px]">
            {plainText(question.label)}
            {mustAnswer(question) ? <Text className="text-[17px] font-medium text-destructive"> *</Text> : null}
          </Text>
          {question.hint ? <Text className="text-[15px] text-muted-foreground">{plainText(question.hint)}</Text> : null}
        </View>
      </View>
      <Answer {...props} />
      {trouble}
    </View>
  );
}
