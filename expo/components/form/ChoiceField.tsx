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

/** A list longer than this gets a search box above it. */
const SEARCH_FROM = 9;

interface Props {
  label: string;
  options: FormOption[];
  multiple: boolean;
  /** One value for a single choice, a list of values for a multiple choice. */
  value: unknown;
  onChange: (value: unknown) => void;
  /** Kept for callers written when only place lists were drop-downs: every list is one now. */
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

export function ChoiceField({ label, options, multiple, value, onChange, emptyText }: Props) {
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

  const summary = options
    .filter((o) => chosen.includes(o.value))
    .map((o) => o.label)
    // An answer kept from before that is not on the list is still shown, never hidden behind "Choose".
    .join(", ") || chosen.join(", ");

  const close = () => {
    setOpen(false);
    setSearch("");
  };
  const placeholder = multiple ? "Select one or more" : "Select";

  // Every list of choices is a compact drop-down, as KoboCollect's "minimal" lists are: the question shows only
  // the answer, and the choices open in a sheet from the bottom of the screen.
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${summary || "not answered"}. Opens the list of choices.`}
        onPress={() => setOpen(true)}
        className={cn("min-h-[52px] flex-row items-center gap-item rounded-control border bg-input px-inset py-item active:opacity-70", summary ? "border-primary/40" : "border-border")}
      >
        <View className="flex-1 gap-inline">
          {multiple && chosen.length > 1 ? <Text className="text-[13px] font-semibold text-primary">{chosen.length} selected</Text> : null}
          <Text className={summary ? "text-[17px]" : "text-[17px] text-muted-foreground"}>{summary || placeholder}</Text>
        </View>
        <SymbolView {...symbolProps("chevron.down")} size={20} tintColor={c.mutedForeground} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" statusBarTranslucent onRequestClose={close}>
        <KeyboardAvoidingView style={{ flex: 1, justifyContent: "flex-end" }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
          <Pressable accessibilityLabel="Close the list of choices" onPress={close} className="absolute inset-0 bg-black/50" />
          <View
            accessibilityViewIsModal
            className="w-full max-w-[640px] self-center overflow-hidden rounded-t-[20px]"
            style={{ backgroundColor: c.background, maxHeight: "80%", paddingBottom: insets.bottom + 12 }}
          >
            <View className="items-center pb-inline pt-stack">
              <View className="h-[4px] w-[36px] rounded-full bg-border" />
            </View>
            <View className="gap-item px-margin pb-item">
              <View className="flex-row items-center gap-item">
                <View className="flex-1 gap-inline">
                  <Text accessibilityRole="header" className="text-[17px] font-semibold">
                    {label}
                  </Text>
                  <Text className="text-[13px] text-muted-foreground">{multiple ? "Choose all that apply" : "Choose one"}</Text>
                </View>
                {chosen.length > 0 ? (
                  <Button
                    variant="ghost"
                    accessibilityLabel={`Clear the answer to ${label}`}
                    onPress={() => {
                      tick();
                      onChange(multiple ? [] : "");
                    }}
                  >
                    Clear
                  </Button>
                ) : null}
                <Button variant={multiple ? "tinted" : "ghost"} onPress={close}>
                  {multiple ? "Done" : "Close"}
                </Button>
              </View>
              {options.length >= SEARCH_FROM ? (
                <Input value={search} onChangeText={setSearch} placeholder="Search" autoCorrect={false} clearButtonMode="while-editing" accessibilityLabel="Search the choices" />
              ) : null}
            </View>
            <FlatList
              data={shown}
              keyExtractor={(option) => option.value}
              keyboardShouldPersistTaps="handled"
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ paddingHorizontal: 20 }}
              renderItem={({ item, index }) => (
                <OptionRow
                  option={item}
                  last={index === shown.length - 1}
                  multiple={multiple}
                  selected={chosen.includes(item.value)}
                  onPress={() => {
                    toggle(item);
                    if (!multiple) close();
                  }}
                />
              )}
              ListEmptyComponent={<Text className="py-group text-center text-[15px] text-muted-foreground">Nothing matches that search.</Text>}
            />
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
