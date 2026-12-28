import { SymbolView } from "expo-symbols";
import { useMemo, useState } from "react";
import { FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import type { FormOption } from "@/lib/forms/logic";
import { tick } from "@/lib/haptics";
import { symbolProps } from "@/lib/symbols";
import { cn } from "@/lib/utils";

import { useFormColors } from "./look";

/** A short list is answered in place; a long one opens a searchable list. */
const INLINE_LIMIT = 6;

interface Props {
  label: string;
  options: FormOption[];
  multiple: boolean;
  /** One value for a single choice, a list of values for a multiple choice. */
  value: unknown;
  onChange: (value: unknown) => void;
  /** Always a drop-down list that opens to search, however few the choices: used for State, LGA and Ward. */
  dropdown?: boolean | undefined;
  /** Said in place of the list while there is nothing to choose from yet. */
  emptyText?: string | undefined;
}

function selectedValues(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  return value === undefined || value === null || value === "" ? [] : [String(value)];
}

function OptionRow({ option, selected, multiple, last, onPress }: { option: FormOption; selected: boolean; multiple: boolean; last: boolean; onPress: () => void }) {
  const c = useFormColors();
  const icon = multiple
    ? selected
      ? symbolProps("checkmark.square.fill", { android: "check_box" })
      : symbolProps("square", { android: "check_box_outline_blank" })
    : selected
      ? symbolProps("checkmark.circle.fill")
      : symbolProps("circle", { android: "radio_button_unchecked" });
  return (
    <Pressable
      accessibilityRole={multiple ? "checkbox" : "radio"}
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      onPress={onPress}
      // The web form's choice rows: full width, 52 points tall, a thin line between them.
      className={cn("min-h-[52px] flex-row items-center gap-item px-inline py-item active:bg-primary/5", last ? null : "border-b border-border")}
    >
      <SymbolView {...icon} size={24} tintColor={selected ? c.primary : c.mutedForeground} />
      <Text className={selected ? "flex-1 text-[17px] font-semibold" : "flex-1 text-[17px]"}>{option.label}</Text>
    </Pressable>
  );
}

export function ChoiceField({ label, options, multiple, value, onChange, dropdown, emptyText }: Props) {
  const c = useFormColors();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const chosen = selectedValues(value);

  const toggle = (option: FormOption) => {
    tick();
    if (multiple) {
      onChange(chosen.includes(option.value) ? chosen.filter((v) => v !== option.value) : [...chosen, option.value]);
    } else {
      // Tapping the chosen answer again clears it, so a slip can be undone.
      onChange(chosen[0] === option.value ? "" : option.value);
    }
  };

  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return needle ? options.filter((o) => o.label.toLowerCase().includes(needle)) : options;
  }, [options, search]);

  if (options.length === 0) {
    return <Text className="text-[15px] text-muted-foreground">{emptyText ?? "Answer the question above first."}</Text>;
  }

  if (!dropdown && options.length <= INLINE_LIMIT) {
    return (
      <View>
        {options.map((option, index) => (
          <OptionRow key={option.value} option={option} multiple={multiple} last={index === options.length - 1} selected={chosen.includes(option.value)} onPress={() => toggle(option)} />
        ))}
      </View>
    );
  }

  const summary = options
    .filter((o) => chosen.includes(o.value))
    .map((o) => o.label)
    // An answer kept from before that is not on the list is still shown, never hidden behind "Choose".
    .join(", ") || chosen.join(", ");

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${summary || "not answered"}. Opens the list of choices.`}
        onPress={() => setOpen(true)}
        className="min-h-[48px] flex-row items-center gap-item rounded-control bg-input px-inset py-item active:opacity-70"
      >
        <Text className={summary ? "flex-1 text-[17px]" : "flex-1 text-[17px] text-muted-foreground"}>{summary || "Choose"}</Text>
        <SymbolView {...symbolProps("chevron.down")} size={20} tintColor={c.mutedForeground} />
      </Pressable>
      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
          <View className="gap-item px-margin pb-item" style={{ paddingTop: Platform.OS === "ios" ? 20 : insets.top + 12 }}>
            <View className="flex-row items-center gap-item">
              <Text accessibilityRole="header" className="flex-1 text-[17px] font-semibold">
                {label}
              </Text>
              <Button variant="ghost" onPress={() => setOpen(false)}>
                Done
              </Button>
            </View>
            <Input value={search} onChangeText={setSearch} placeholder="Search" autoCorrect={false} clearButtonMode="while-editing" accessibilityLabel="Search the choices" />
          </View>
          <FlatList
            data={shown}
            keyExtractor={(option) => option.value}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 20 }}
            renderItem={({ item, index }) => (
              <OptionRow
                option={item}
                last={index === shown.length - 1}
                multiple={multiple}
                selected={chosen.includes(item.value)}
                onPress={() => {
                  toggle(item);
                  if (!multiple) setOpen(false);
                }}
              />
            )}
            ListEmptyComponent={<Text className="py-group text-center text-[15px] text-muted-foreground">Nothing matches that search.</Text>}
          />
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
