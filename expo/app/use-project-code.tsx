import { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, type TextInputInstance, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SymbolView } from "expo-symbols";

import { CardScanner, scannerAvailable, type ScannerWords } from "@/components/card-scanner";
import { FieldCard } from "@/components/field-card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { joinFormProblem, parseProjectQr } from "@/lib/device-core";
import { success } from "@/lib/haptics";
import { joinAsDevice } from "@/lib/session";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

const WORDS: ScannerWords = {
  denied: "Camera access is off for Amehnities. Allow it to scan the project QR code, or type the project code below.",
  failed: "The camera could not be started on this device. Type the project code below.",
  missing: "Scanning is not available in this version of the app. Update the app, or type the project code below.",
  hint: "Hold the project QR code inside the square.",
};

const OFFLINE = "There is no connection. Joining a project needs the internet once; after that the app works without it.";

/**
 * Account-free access (named so the sign-in screen stays the first screen without an account), as on the web's Join your project page: scan the project QR code or type the project code,
 * add the PIN when the project has one, and name this collector or phone. No username or password.
 */
export default function JoinScreen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [label, setLabel] = useState("");
  const [scanning, setScanning] = useState(false);
  const [scanned, setScanned] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const name = useRef<TextInputInstance>(null);

  const read = (text: string) => {
    setScanning(false);
    const found = parseProjectQr(text);
    if (!found) {
      setScanned(null);
      setProblem("That is not a project QR code. Scan the code your supervisor gave you, or type the project code.");
      return;
    }
    setCode(found.code);
    setPin(found.pin ?? "");
    setProblem(null);
    setScanned("Project code scanned. Now name this collector or phone.");
    name.current?.focus();
  };

  const submit = async () => {
    const missing = joinFormProblem(code, label);
    if (missing) {
      setProblem(missing);
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      const joined = await joinAsDevice({ code, label, ...(pin.trim() ? { pin } : {}) });
      success();
      toast.show({ message: joined.forms === 1 ? `Joined ${joined.projectName}. 1 form is on this phone.` : `Joined ${joined.projectName}. ${joined.forms} forms are on this phone.` });
    } catch (error) {
      const failure = error as { offline?: boolean; reason?: string };
      setProblem(failure.offline ? OFFLINE : failure.reason || "Could not join this project. Please try again.");
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        className="bg-background"
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingTop: 12, paddingHorizontal: 20, paddingBottom: insets.bottom + 32, gap: 12, width: "100%", maxWidth: 480, alignSelf: "center" }}
      >
        <View className="gap-stack pb-stack">
          <Text accessibilityRole="header" className="text-[28px] font-bold leading-[34px]" style={{ letterSpacing: -0.4 }}>
            Join your project
          </Text>
          <Text className="text-[17px] text-muted-foreground">Scan the project QR code or enter the details from your supervisor. No username or password is needed.</Text>
        </View>

        {scanning ? (
          <View className="gap-item">
            <CardScanner onScanned={read} words={WORDS} />
            <Button variant="tinted" onPress={() => setScanning(false)}>
              Stop scanning
            </Button>
          </View>
        ) : (
          <Button
            variant="tinted"
            disabled={busy}
            onPress={() => {
              setProblem(null);
              setScanned(null);
              setScanning(true);
            }}
          >
            {scannerAvailable ? "Scan project QR code" : "Scan project QR code (not available)"}
          </Button>
        )}
        {scanned ? (
          <Text accessibilityLiveRegion="polite" className="text-[15px] text-primary">
            {scanned}
          </Text>
        ) : null}

        <View className="flex-row items-center gap-item py-inline">
          <View className="h-hairline flex-1 bg-border" />
          <Text className="text-[13px] text-muted-foreground">or enter details</Text>
          <View className="h-hairline flex-1 bg-border" />
        </View>

        <FieldCard label="Project code" required>
          <Input
            value={code}
            onChangeText={(text) => setCode(text.toUpperCase())}
            placeholder="e.g. K7M2QP"
            autoCapitalize="characters"
            autoCorrect={false}
            autoComplete="off"
            accessibilityLabel="Project code"
            className="text-center text-[22px] font-semibold"
            style={{ letterSpacing: 4 }}
          />
        </FieldCard>
        <FieldCard label="Project PIN" hint="Only if your supervisor gave you one.">
          <Input value={pin} onChangeText={setPin} placeholder="Enter PIN if provided" keyboardType="number-pad" autoComplete="off" accessibilityLabel="Project PIN, optional" />
        </FieldCard>
        <FieldCard label="Collector or device name" hint="Saved with every entry this phone sends." required>
          <Input ref={name} value={label} onChangeText={setLabel} placeholder="e.g. Aisha — Kaugama 3" maxLength={120} autoCapitalize="words" accessibilityLabel="Collector or device name" returnKeyType="go" onSubmitEditing={submit} />
        </FieldCard>

        {problem ? (
          <Text accessibilityLiveRegion="polite" className="text-[15px] text-destructive">
            {problem}
          </Text>
        ) : null}
        <Button disabled={busy} onPress={submit}>
          {busy ? "Joining…" : "Open project workspace"}
        </Button>

        <View className="flex-row items-start gap-item rounded-card bg-card px-inset py-item">
          <SymbolView {...symbolProps("wifi.slash", { android: "wifi_off" })} size={22} tintColor={c.primary} />
          <Text className="flex-1 text-[15px] text-muted-foreground">A connection is only needed to join once. Your forms, drafts and saved entries stay available without one.</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
