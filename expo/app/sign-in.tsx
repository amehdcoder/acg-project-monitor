import { Image } from "expo-image";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { signIn, signInReady } from "@/lib/session";

export default function SignInScreen() {
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!email.trim() || !password) {
      setProblem("Enter your email and password.");
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      await signIn(email.trim(), password);
    } catch {
      setProblem("That email and password did not match an account, or there is no connection.");
    }
    setBusy(false);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        className="bg-background"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingHorizontal: 20, paddingTop: insets.top + 32, paddingBottom: insets.bottom + 32, width: "100%", maxWidth: 480, alignSelf: "center" }}
      >
        <View className="items-center gap-item pb-pause">
          <Image source={require("../assets/brand-mark.png")} style={{ width: 112, height: 112 }} contentFit="contain" accessibilityLabel="Amehnities" />
          <Text accessibilityRole="header" className="text-[34px] font-bold leading-[41px]" style={{ letterSpacing: -0.6 }}>
            Amehnities
          </Text>
          <Text className="text-center text-[17px] text-muted-foreground">Your project forms and beneficiary records, in the field.</Text>
        </View>
        {signInReady ? (
          <View className="gap-item">
            <Input value={email} onChangeText={setEmail} placeholder="Email" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="username" autoComplete="email" accessibilityLabel="Email" />
            <Input value={password} onChangeText={setPassword} placeholder="Password" secureTextEntry textContentType="password" autoComplete="current-password" accessibilityLabel="Password" onSubmitEditing={submit} returnKeyType="go" />
            {problem ? (
              <Text accessibilityLiveRegion="polite" className="text-[15px] text-destructive">
                {problem}
              </Text>
            ) : null}
            <Button disabled={busy} onPress={submit}>
              {busy ? "Signing in…" : "Sign in"}
            </Button>
            <Text className="pt-stack text-center text-[13px] text-muted-foreground">
              Use the same account as Amehnities on the web. Accounts are created by your administrator.
            </Text>
          </View>
        ) : (
          <View className="gap-stack rounded-card bg-card px-inset py-inset">
            <Text className="text-[17px] font-semibold">Sign-in is being connected</Text>
            <Text className="text-[15px] text-muted-foreground">
              This app uses the same accounts as Amehnities on the web. Signing in here is switched on in the next update.
            </Text>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
