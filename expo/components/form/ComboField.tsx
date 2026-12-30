import { SymbolView } from "expo-symbols";
import { useMemo, useState } from "react";
import { FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { tick } from "@/lib/haptics";
import type { Suggestion } from "@/lib/microplan-places";
import { symbolProps } from "@/lib/symbols";
import { cn } from "@/lib/utils";

import { useFormColors } from "./look";

interface Props {
  label: string;
  value: string;
  suggestions: Suggestion[];
  /** Keeps a name typed by hand. */
  onText: (text: string) => void;
  /** Keeps a name picked from the list. */
  onPick: (suggestion: Suggestion) => void;
  invalid?: boolean | undefined;
}

/** Rows drawn at first; scrolling to the end brings more, as the web list does. */
const PAGE = 60;

/**
 * A name picked from a list or typed when it is not there, as the web form's "search or add" boxes: the box shows
 * the answer, and the list opens in a sheet with a search that also offers to add what was typed.
 */
export function ComboField({ label, value, suggestions, onText, onPick, invalid }: Props) {
  const c = useFormColors();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const needle = search.trim().toLowerCase();
  const found = useMemo(() => (needle ? suggestions.filter((item) => item.label.toLowerCase().includes(needle)) : suggestions), [suggestions, needle]);
  // What was typed can be added when the list does not already hold it.
  const typed = search.trim();
  const canAdd = typed.length > 1 && !suggestions.some((item) => item.label.toLowerCase() === needle);

  const close = () => {
    setOpen(false);
    setSearch("");
    setLimit(PAGE);
  };

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value || "not answered"}. Opens the list to search or add a name.`}
        onPress={() => setOpen(true)}
        className={cn("min-h-[52px] flex-row items-center gap-item rounded-control border bg-input px-inset py-item active:opacity-70", invalid ? "border-destructive" : value ? "border-primary/40" : "border-border")}
      >
        <Text className={value ? "flex-1 text-[17px]" : "flex-1 text-[17px] text-muted-foreground"}>{value || "Search or add"}</Text>
        <SymbolView {...symbolProps("chevron.up.chevron.down", { android: "unfold_more" })} size={18} tintColor={c.mutedForeground} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" statusBarTranslucent onRequestClose={close}>
        <KeyboardAvoidingView style={{ flex: 1, justifyContent: "flex-end" }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
          <Pressable accessibilityLabel="Close the list" onPress={close} className="absolute inset-0 bg-black/50" />
          <View accessibilityViewIsModal className="w-full max-w-[640px] self-center overflow-hidden rounded-t-[20px]" style={{ backgroundColor: c.background, maxHeight: "85%", paddingBottom: insets.bottom + 12 }}>
            <View className="items-center pb-inline pt-stack">
              <View className="h-[4px] w-[36px] rounded-full bg-border" />
            </View>
            <View className="gap-item px-margin pb-item">
              <View className="flex-row items-center gap-item">
                <View className="flex-1 gap-inline">
                  <Text accessibilityRole="header" className="text-[17px] font-semibold">
                    {label}
                  </Text>
                  <Text className="text-[13px] text-muted-foreground">{suggestions.length ? "Pick one, or type a name to add it" : "Type the name, then add it"}</Text>
                </View>
                {value ? (
                  <Button
                    variant="ghost"
                    accessibilityLabel={`Clear the answer to ${label}`}
                    onPress={() => {
                      tick();
                      onText("");
                    }}
                  >
                    Clear
                  </Button>
                ) : null}
                <Button variant="ghost" onPress={close}>
                  Close
                </Button>
              </View>
              <Input
                value={search}
                onChangeText={(text) => {
                  setSearch(text);
                  setLimit(PAGE);
                }}
                placeholder="Type to search or add new"
                autoCorrect={false}
                maxLength={150}
                clearButtonMode="while-editing"
                accessibilityLabel={`Search ${label}`}
              />
              {canAdd ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    tick();
                    onText(typed);
                    close();
                  }}
                  className="min-h-[48px] flex-row items-center gap-item rounded-control bg-primary/10 px-inset active:opacity-70"
                >
                  <SymbolView {...symbolProps("plus")} size={18} tintColor={c.primary} />
                  <Text className="flex-1 text-[16px] font-semibold text-primary">Add “{typed}”</Text>
                </Pressable>
              ) : null}
              {found.length ? (
                <Text className="text-[12px] font-semibold uppercase text-muted-foreground" style={{ letterSpacing: 0.4 }}>
                  {found.length === 1 ? "1 result" : `${found.length.toLocaleString()} results`}
                </Text>
              ) : null}
            </View>
            <FlatList
              data={found.slice(0, limit)}
              keyExtractor={(item) => item.value}
              keyboardShouldPersistTaps="handled"
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ paddingHorizontal: 20 }}
              onEndReached={() => setLimit((now) => Math.min(found.length, now + PAGE))}
              onEndReachedThreshold={0.6}
              renderItem={({ item, index }) => {
                const selected = item.value === value;
                return (
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    aria-checked={selected}
                    onPress={() => {
                      tick();
                      onPick(item);
                      close();
                    }}
                    className={cn("min-h-[52px] flex-row items-center gap-item px-inline py-item active:bg-primary/5", index === Math.min(found.length, limit) - 1 ? null : "border-b border-border")}
                  >
                    <SymbolView {...(selected ? symbolProps("checkmark.circle.fill") : symbolProps("circle", { android: "radio_button_unchecked" }))} size={22} tintColor={selected ? c.primary : c.mutedForeground} />
                    <Text className={selected ? "flex-1 text-[17px] font-semibold" : "flex-1 text-[17px]"}>{item.label}</Text>
                    {item.lat != null && item.lng != null ? <SymbolView {...symbolProps("mappin.and.ellipse", { android: "location_on" })} size={16} tintColor={c.mutedForeground} /> : null}
                  </Pressable>
                );
              }}
              ListEmptyComponent={<Text className="py-group text-center text-[15px] text-muted-foreground">{suggestions.length ? "No results. Type a name to add it." : "No list for this place on this phone yet. Type the name to add it."}</Text>}
            />
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
