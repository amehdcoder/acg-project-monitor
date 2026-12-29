import { SymbolView } from "expo-symbols";
import { useCallback, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AttachmentsField } from "@/components/attachments-field";
import { FieldCard } from "@/components/field-card";
import { ChoiceField } from "@/components/form/ChoiceField";
import { DateField } from "@/components/native";
import { SignatureField } from "@/components/signature-field";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import type { GetRecordsSetupOutput } from "@/lib/api.gen";
import { today } from "@/lib/dates";
import { documentProblem, type ConsentAnswers, type LocalFile } from "@/lib/files-core";
import { tick } from "@/lib/haptics";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

type DocumentsSetup = NonNullable<GetRecordsSetupOutput["documents"]>;

/** What the form hands over to be kept and sent. */
export interface DocumentSubmission {
  serviceName: string;
  serviceDate: string;
  files: LocalFile[];
  consent: Omit<ConsentAnswers, "signature"> & { signature: string; signedAt: string };
  notes: string | null;
}

interface Props {
  setup: DocumentsSetup;
  person: string | null;
  serviceName: string;
  onServiceName: (name: string) => void;
  /** Resolves a problem to show, or null once the record is kept. */
  onSubmit: (submission: DocumentSubmission) => Promise<string | null>;
}

const two = (n: number) => String(n).padStart(2, "0");
const toDay = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;

/**
 * A Documents record, as the web form records it: the files and the informed-consent acknowledgement the record
 * officer signs. Documents are records, not care given, so there is no status, result or outcome here.
 */
export function DocumentsForm({ setup, person, serviceName, onServiceName, onSubmit }: Props) {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const [date, setDate] = useState(() => new Date());
  const [files, setFiles] = useState<LocalFile[]>([]);
  const [consent, setConsent] = useState<ConsentAnswers>({
    givenBy: setup.givers[0]?.value ?? "",
    givenByName: "",
    relationship: "",
    language: "",
    mode: setup.modes[0]?.value ?? "",
    witnessName: "",
    confirmed: [],
    officerName: "",
    officerDesignation: "",
    signature: null,
  });
  const [notes, setNotes] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof ConsentAnswers>(key: K, value: ConsentAnswers[K]) => {
    setConsent((previous) => ({ ...previous, [key]: value }));
    setProblem(null);
  };
  const sign = useCallback((signature: string | null) => {
    setConsent((previous) => ({ ...previous, signature }));
    setProblem(null);
  }, []);
  const needsWitness = setup.modes.find((mode) => mode.value === consent.mode)?.witness === true;
  const forSomeoneElse = consent.givenBy !== (setup.givers[0]?.value ?? "beneficiary");
  const rules = setup.accept[serviceName];

  const save = async () => {
    const found = documentProblem({ serviceName, date: toDay(date), files: files.length, consent }, setup, today());
    if (found || !consent.signature) {
      setProblem(found ?? "The record officer must sign.");
      return;
    }
    setSaving(true);
    const failed = await onSubmit({
      serviceName,
      serviceDate: toDay(date),
      files,
      consent: {
        ...consent,
        givenByName: consent.givenByName.trim(),
        relationship: forSomeoneElse ? consent.relationship.trim() : "",
        language: consent.language.trim(),
        witnessName: needsWitness ? consent.witnessName.trim() : "",
        officerName: consent.officerName.trim(),
        officerDesignation: consent.officerDesignation.trim(),
        signature: consent.signature,
        signedAt: new Date().toISOString(),
      },
      notes: notes.trim() || null,
    });
    if (failed) {
      setSaving(false);
      setProblem(failed);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={Platform.OS === "ios" ? 96 : 0}>
      <View className="flex-1 bg-background">
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 44 + 24 + insets.bottom + 72, gap: 24, width: "100%", maxWidth: 640, alignSelf: "center" }}
        >
          {person ? <Text className="text-[15px] text-muted-foreground">For {person}</Text> : null}
          <FieldCard label="Document type" required>
            <ChoiceField
              label="Document type"
              multiple={false}
              options={setup.services.map((service) => ({ label: service, value: service, parentValue: null }))}
              value={serviceName}
              onChange={(value) => {
                if (value) onServiceName(String(value));
                setProblem(null);
              }}
            />
          </FieldCard>
          <DateField label="Date obtained" value={date} onChange={setDate} />
          <FieldCard label="Attachments" required hint="Attach as many documents, pictures, videos or audio clips as needed.">
            <AttachmentsField
              what={serviceName || "this record"}
              rules={rules}
              limits={setup}
              value={files}
              onChange={(next) => {
                setFiles(next);
                setProblem(null);
              }}
            />
          </FieldCard>

          <View className="gap-group rounded-card border border-primary/30 bg-card p-inset">
            <View className="flex-row items-start gap-item">
              <SymbolView {...symbolProps("checkmark.shield", { android: "verified_user" })} size={24} tintColor={c.primary} />
              <View className="flex-1 gap-inline">
                <Text accessibilityRole="header" className="text-[17px] font-semibold">
                  Informed consent acknowledgement
                </Text>
                <Text className="text-[13px] text-muted-foreground">Completed by the record officer. All statements must be confirmed and signed before this document can be saved.</Text>
              </View>
            </View>

            <FieldCard label="Consent given by" required>
              <ChoiceField label="Consent given by" multiple={false} options={setup.givers.map((item) => ({ ...item, parentValue: null }))} value={consent.givenBy} onChange={(value) => value && set("givenBy", String(value))} />
            </FieldCard>
            <FieldCard label="Full name of the person consenting">
              <Input value={consent.givenByName} onChangeText={(text) => set("givenByName", text)} autoCapitalize="words" placeholder="Full name" accessibilityLabel="Full name of the person consenting" />
            </FieldCard>
            {forSomeoneElse ? (
              <FieldCard label="Relationship to the beneficiary">
                <Input value={consent.relationship} onChangeText={(text) => set("relationship", text)} placeholder="For example, mother" accessibilityLabel="Relationship to the beneficiary" />
              </FieldCard>
            ) : null}
            <FieldCard label="Language used for the explanation">
              <Input value={consent.language} onChangeText={(text) => set("language", text)} placeholder="e.g. Hausa" accessibilityLabel="Language used for the explanation" />
            </FieldCard>
            <FieldCard label="How consent was given" required>
              <ChoiceField label="How consent was given" multiple={false} options={setup.modes.map((item) => ({ label: item.label, value: item.value, parentValue: null }))} value={consent.mode} onChange={(value) => value && set("mode", String(value))} />
            </FieldCard>
            {needsWitness ? (
              <FieldCard label="Impartial witness name" required>
                <Input value={consent.witnessName} onChangeText={(text) => set("witnessName", text)} autoCapitalize="words" placeholder="Full name" accessibilityLabel="Impartial witness name" />
              </FieldCard>
            ) : null}

            <View className="overflow-hidden rounded-control bg-muted">
              {setup.attestations.map((item, index) => {
                const checked = consent.confirmed.includes(item.id);
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked }}
                    aria-checked={checked}
                    onPress={() => {
                      tick();
                      set("confirmed", checked ? consent.confirmed.filter((id) => id !== item.id) : [...consent.confirmed, item.id]);
                    }}
                    className={index === 0 ? "min-h-[52px] flex-row items-start gap-item px-inset py-item active:opacity-70" : "min-h-[52px] flex-row items-start gap-item border-t border-border px-inset py-item active:opacity-70"}
                  >
                    <SymbolView {...(checked ? symbolProps("checkmark.square.fill", { android: "check_box" }) : symbolProps("square", { android: "check_box_outline_blank" }))} size={24} tintColor={checked ? c.primary : c.mutedForeground} />
                    <Text className="flex-1 text-[15px]">{item.text}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text className="text-[13px] text-muted-foreground">
              {consent.confirmed.length} of {setup.attestations.length} statements confirmed
            </Text>

            <View className="rounded-control border border-border bg-background p-inset">
              <Text className="text-[15px] font-medium">I attest that the consent recorded here was INFORMED CONSENT, freely given after a full explanation, and that I have recorded it truthfully.</Text>
            </View>

            <FieldCard label="Record officer — full name" required>
              <Input value={consent.officerName} onChangeText={(text) => set("officerName", text)} autoCapitalize="words" placeholder="Full name" accessibilityLabel="Record officer, full name" />
            </FieldCard>
            <FieldCard label="Designation">
              <Input value={consent.officerDesignation} onChangeText={(text) => set("officerDesignation", text)} placeholder="e.g. Records Officer" accessibilityLabel="Designation" />
            </FieldCard>
            <FieldCard label="Record officer signature" required hint="Your account and the time are recorded with the signature.">
              <SignatureField label="Record officer signature" value={consent.signature} onChange={sign} />
            </FieldCard>
          </View>

          <FieldCard label="Notes (optional)">
            <Input value={notes} onChangeText={setNotes} multiline placeholder="Anything else to keep with these documents" accessibilityLabel="Notes" />
          </FieldCard>
        </ScrollView>
        <View className="absolute bottom-0 left-0 right-0 gap-stack border-t-hairline border-border bg-background px-margin pt-item" style={{ paddingBottom: insets.bottom + 12 }}>
          <Text accessibilityLiveRegion="polite" className={problem ? "text-[13px] text-destructive" : "text-[13px] text-muted-foreground"}>
            {problem ?? "Choose a document type, attach at least one file, confirm every consent statement and sign."}
          </Text>
          <Button disabled={saving} onPress={save}>
            {saving ? "Saving…" : "Save document"}
          </Button>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
