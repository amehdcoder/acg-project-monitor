import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CardScanner } from "@/components/card-scanner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { ApiError, findBeneficiaryByCase, type ListBeneficiariesOutput } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { caseIdFromScan } from "@/lib/records-core";
import { readJson } from "@/lib/storage";

type Person = ListBeneficiariesOutput["records"][number];

/** Opens one person's record from their patient card (QR code or barcode) or from a typed case number. */
export default function FindRecordScreen() {
  const { projectId } = useLocalSearchParams<{ projectId?: string }>();
  const insets = useSafeAreaInsets();
  const [typed, setTyped] = useState("");
  const [scanning, setScanning] = useState(false);
  // Each scan mounts a fresh camera, so a card that was not found can be tried again.
  const [round, setRound] = useState(0);
  const [looking, setLooking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const turn = useRef(0);

  const find = async (text: string) => {
    const caseId = caseIdFromScan(text);
    if (!caseId) {
      setProblem("Type the case number printed on the card.");
      return;
    }
    const mine = ++turn.current;
    setLooking(true);
    setProblem(null);
    setScanning(false);
    let found: string | null = null;
    let message = `No record with case number ${caseId} that your account can see.`;
    try {
      const answer = await findBeneficiaryByCase({ code: text.trim(), ...(projectId ? { projectId } : {}) });
      found = answer.record?.id ?? null;
    } catch (error) {
      // Without signal the card still opens a person kept in the copy of the register saved on this phone.
      const saved = projectId ? await readJson<Person[]>(`saved:records:${projectId}`) : null;
      found = saved?.find((person) => person.caseId.trim().toLowerCase() === caseId.toLowerCase())?.id ?? null;
      message =
        error instanceof ApiError && error.status === 403
          ? "Your account is not set up to open records here."
          : `Case number ${caseId} could not be checked and is not in the copy saved on this phone. Check your connection and try again.`;
    }
    if (mine !== turn.current) return;
    setLooking(false);
    if (found) {
      success();
      router.replace({ pathname: "/record/[id]", params: { id: found } });
    } else {
      setTyped(caseId);
      setProblem(message);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={Platform.OS === "ios" ? 96 : 0}>
      <ScrollView
        className="bg-background"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: insets.bottom + 48, gap: 32, width: "100%", maxWidth: 640, alignSelf: "center" }}
      >
        <View className="gap-item">
          <Text className="text-[17px] font-semibold">Patient card</Text>
          {scanning ? (
            <CardScanner key={round} onScanned={(text) => void find(text)} />
          ) : (
            <Text className="text-[15px] text-muted-foreground">Scan the QR code or the barcode on the person's card to open their record.</Text>
          )}
          <View className="flex-row">
            {scanning ? (
              <Button variant="ghost" onPress={() => setScanning(false)}>
                Stop scanning
              </Button>
            ) : (
              <Button
                disabled={looking}
                onPress={() => {
                  setProblem(null);
                  setRound((n) => n + 1);
                  setScanning(true);
                }}
              >
                Scan patient card
              </Button>
            )}
          </View>
        </View>

        <View className="gap-item">
          <Text className="text-[17px] font-semibold">Case number</Text>
          <Input
            value={typed}
            onChangeText={(value) => {
              setTyped(value);
              setProblem(null);
            }}
            placeholder="As printed on the card"
            autoCapitalize="characters"
            autoCorrect={false}
            returnKeyType="search"
            onSubmitEditing={() => void find(typed)}
            accessibilityLabel="Case number"
          />
          {problem ? (
            <Text accessibilityLiveRegion="polite" className="text-[15px] text-destructive">
              {problem}
            </Text>
          ) : null}
          <View className="flex-row">
            <Button variant="tinted" disabled={looking || !typed.trim()} onPress={() => void find(typed)}>
              {looking ? "Looking…" : "Open record"}
            </Button>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
