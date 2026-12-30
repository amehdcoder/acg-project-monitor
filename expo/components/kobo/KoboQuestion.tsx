import { SymbolView } from "expo-symbols";
import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, TextInput, View } from "react-native";

import { ChoiceField } from "@/components/form/ChoiceField";
import { DateField } from "@/components/native";
import { PhotoField } from "@/components/photo-field";
import { Text } from "@/components/ui/Text";
import { tick } from "@/lib/haptics";
import { choicesFor, fillLabel, isPlace, mustAnswer, styled, textOf, type Answers, type Field, type Model } from "@/lib/kobo/engine";
import type { KoboColors } from "@/lib/kobo/look";
import { dayOf } from "@/lib/kobo/xpath";
import { capturePosition } from "@/lib/location";
import { isLocalPhoto } from "@/lib/photos-core";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

interface Props {
  model: Model;
  answers: Answers;
  field: Field;
  problem: string | null;
  kobo: KoboColors;
  onChange: (value: unknown) => void;
}

const has = (appearance: string | null, word: string) => !!appearance && appearance.split(/\s+/).includes(word);

/** One answer row of a list of choices, as KoboCollect draws it: a radio button or a tick box, then the choice. */
function ChoiceRow({ label, selected, multiple, kobo, onPress }: { label: string; selected: boolean; multiple: boolean; kobo: KoboColors; onPress: () => void }) {
  const c = useThemeColors();
  const icon = multiple
    ? selected
      ? symbolProps("checkmark.square.fill", { android: "check_box" })
      : symbolProps("square", { android: "check_box_outline_blank" })
    : selected
      ? symbolProps("largecircle.fill.circle", { android: "radio_button_checked" })
      : symbolProps("circle", { android: "radio_button_unchecked" });
  return (
    <Pressable accessibilityRole={multiple ? "checkbox" : "radio"} accessibilityState={{ checked: selected }} aria-checked={selected} onPress={onPress} className="min-h-[48px] flex-row items-center gap-item py-stack active:opacity-60">
      <SymbolView {...icon} size={24} tintColor={selected ? kobo.accent : c.mutedForeground} />
      <Text className="flex-1 text-[17px] leading-[23px]">{label}</Text>
    </Pressable>
  );
}

/** A button in KoboCollect's manner: its name in capitals on the app's blue. */
export function KoboButton({ label, kobo, onPress, disabled, outline, icon }: { label: string; kobo: KoboColors; onPress: () => void; disabled?: boolean; outline?: boolean; icon?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      className="min-h-[48px] shrink flex-row items-center justify-center gap-stack rounded-[6px] px-[16px] py-[10px] active:opacity-70"
      style={{ backgroundColor: outline ? "transparent" : kobo.accent, borderWidth: outline ? 1 : 0, borderColor: kobo.accent, opacity: disabled ? 0.5 : 1 }}
    >
      {icon ? <SymbolView {...symbolProps(icon as Parameters<typeof symbolProps>[0])} size={20} tintColor={outline ? kobo.accent : kobo.onAccent} /> : null}
      <Text className="shrink text-center text-[15px] font-semibold uppercase" style={{ color: outline ? kobo.accent : kobo.onAccent, letterSpacing: 0.4 }}>
        {label}
      </Text>
    </Pressable>
  );
}

function GeoPoint({ value, kobo, onChange }: { value: unknown; kobo: KoboColors; onChange: (value: unknown) => void }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const capture = async () => {
    setBusy(true);
    setProblem(null);
    const result = await capturePosition();
    setBusy(false);
    if ("position" in result) onChange(result.position);
    else setProblem(result.problem);
  };
  const place = isPlace(value) ? value : null;
  return (
    <View className="gap-item">
      {place ? (
        <View className="gap-inline">
          <Text selectable className="text-[16px]">Latitude: {place.lat.toFixed(6)}</Text>
          <Text selectable className="text-[16px]">Longitude: {place.lng.toFixed(6)}</Text>
          {typeof place.accuracy === "number" ? <Text className="text-[16px]">Accuracy: {place.accuracy.toFixed(1)} m</Text> : null}
        </View>
      ) : null}
      <View className="flex-row flex-wrap items-center gap-item">
        <KoboButton label={busy ? "Finding your location…" : place ? "Change location" : "Start GeoPoint"} icon="mappin.and.ellipse" kobo={kobo} disabled={busy} onPress={() => void capture()} />
        {busy ? <ActivityIndicator /> : null}
      </View>
      {problem ? <Text accessibilityLiveRegion="polite" className="text-[14px] text-destructive">{problem}</Text> : null}
    </View>
  );
}

/** One question of a KoboToolbox form, drawn as KoboCollect draws it. */
export function KoboQuestion({ model, answers, field, problem, kobo, onChange }: Props) {
  const c = useThemeColors();
  const { row } = field.item;
  const value = answers[field.key];
  const label = useMemo(() => styled(fillLabel(model, answers, row.label, field.indices)), [model, answers, row.label, field.indices]);
  const hint = useMemo(() => styled(fillLabel(model, answers, row.hint, field.indices)).text, [model, answers, row.hint, field.indices]);
  const required = mustAnswer(model, answers, field);
  const select = row.type === "select_one" || row.type === "select_multiple";
  // Worked out only for a list of choices; the long place lists are kept from one draw to the next.
  const choices = select ? choicesFor(model, answers, field.item, field.indices) : [];
  const options = useMemo(() => choices.map((choice) => ({ label: choice.label, value: choice.name, parentValue: null })), [choices]);
  const multiple = row.type === "select_multiple";
  const picked = Array.isArray(value) ? value.map(String) : textOf(value) ? [textOf(value)] : [];
  const name = label.text || field.item.name;

  let input = null;
  if (row.readOnly && row.type !== "note") {
    input = <Text className="text-[17px]">{textOf(value) || "—"}</Text>;
  } else if (select) {
    if (has(row.appearance, "minimal") || has(row.appearance, "autocomplete") || has(row.appearance, "search")) {
      input = <ChoiceField label={name} options={options} multiple={multiple} value={multiple ? picked : (picked[0] ?? "")} onChange={onChange} emptyText="Answer the question it depends on first." />;
    } else if (!options.length) {
      input = <Text className="text-[15px] text-muted-foreground">Answer the question it depends on first.</Text>;
    } else {
      input = (
        <View accessibilityRole={multiple ? undefined : "radiogroup"}>
          {options.map((option) => (
            <ChoiceRow
              key={option.value}
              label={option.label}
              multiple={multiple}
              kobo={kobo}
              selected={picked.includes(option.value)}
              onPress={() => {
                tick();
                if (multiple) onChange(picked.includes(option.value) ? picked.filter((item) => item !== option.value) : [...picked, option.value]);
                else onChange(picked[0] === option.value ? "" : option.value);
              }}
            />
          ))}
        </View>
      );
    }
  } else if (row.type === "geopoint") {
    input = <GeoPoint value={value} kobo={kobo} onChange={onChange} />;
  } else if (row.type === "image") {
    input = <PhotoField label={name} value={isLocalPhoto(value) ? value : null} onChange={onChange} />;
  } else if (row.type === "acknowledge") {
    input = <ChoiceRow label="OK. Please continue." multiple kobo={kobo} selected={textOf(value) === "OK"} onPress={() => { tick(); onChange(textOf(value) === "OK" ? "" : "OK"); }} />;
  } else if (row.type === "date") {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(textOf(value)) ? new Date(`${textOf(value)}T12:00:00`) : null;
    input = day ? (
      <View className="flex-row flex-wrap items-center gap-item">
        <DateField label={name} value={day} onChange={(next: Date) => onChange(dayOf(next))} />
        <KoboButton label="Clear" outline kobo={kobo} onPress={() => onChange("")} />
      </View>
    ) : (
      <View className="flex-row">
        <KoboButton label="Select date" icon="calendar" kobo={kobo} onPress={() => onChange(dayOf(new Date()))} />
      </View>
    );
  } else if (row.type !== "note") {
    const number = row.type === "integer" || row.type === "decimal";
    const long = has(row.appearance, "multiline");
    input = (
      <TextInput
        accessibilityLabel={name}
        value={typeof value === "string" ? value : textOf(value)}
        onChangeText={onChange}
        keyboardType={row.type === "integer" ? "number-pad" : row.type === "decimal" ? "decimal-pad" : "default"}
        inputMode={row.type === "integer" ? "numeric" : row.type === "decimal" ? "decimal" : "text"}
        multiline={long}
        autoCorrect={!number}
        placeholder={row.type === "time" ? "HH:MM" : row.type === "datetime" ? "YYYY-MM-DD HH:MM" : undefined}
        placeholderTextColor={c.mutedForeground}
        selectionColor={kobo.accent}
        className="min-h-[48px] border-b-2 px-[2px] py-stack text-[18px] text-foreground"
        style={{ borderBottomColor: problem ? c.destructive : kobo.accent, textAlignVertical: long ? "top" : "center", minHeight: long ? 96 : 48 }}
      />
    );
  }

  return (
    <View className="gap-stack" testID={`kobo-question-${field.key}`}>
      <Text accessibilityRole={row.type === "note" ? "text" : "header"} className="text-[19px] leading-[26px]" style={{ fontWeight: label.bold ? "700" : "500", fontStyle: label.italic ? "italic" : "normal", ...(label.color ? { color: label.color } : {}) }}>
        {required ? <Text className="text-[19px] font-bold" style={{ color: kobo.required }}>* </Text> : null}
        {name}
      </Text>
      {hint ? <Text className="text-[15px] leading-[21px] text-muted-foreground">{hint}</Text> : null}
      {input}
      {problem ? (
        <Text accessibilityLiveRegion="polite" className="text-[14px] font-semibold text-destructive">
          {problem}
        </Text>
      ) : null}
    </View>
  );
}
