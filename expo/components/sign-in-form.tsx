import { useState } from "react";
import { View } from "react-native";

import { GoogleButton } from "@/components/google-button";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { signIn, signInWithGoogle } from "@/lib/session";

const OFFLINE = "There is no connection. Signing in needs the internet once; after that the app opens without it.";

/** Google or email and password. Used the one time a phone signs in, and to confirm the account if that ever lapses. */
export function SignInForm({ onDone }: { onDone?: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<"google" | "password" | null>(null);

  const google = async () => {
    setBusy("google");
    setProblem(null);
    try {
      // Closing Google's page without signing in is not an error: the person simply stays here.
      if (await signInWithGoogle()) onDone?.();
    } catch (error) {
      setProblem((error as { offline?: boolean }).offline ? OFFLINE : "Google sign-in did not finish. Try again, or use your email and password.");
    }
    setBusy(null);
  };

  const submit = async () => {
    if (!email.trim() || !password) {
      setProblem("Enter your email and password.");
      return;
    }
    setBusy("password");
    setProblem(null);
    try {
      await signIn(email.trim(), password);
      onDone?.();
    } catch (error) {
      setProblem((error as { offline?: boolean }).offline ? OFFLINE : "That email and password did not match an account.");
    }
    setBusy(null);
  };

  return (
    <View className="gap-item">
      <GoogleButton label="Sign in with Google" disabled={busy !== null} onPress={google} />
      <View className="flex-row items-center gap-item py-inline">
        <View className="h-hairline flex-1 bg-border" />
        <Text className="text-[13px] text-muted-foreground">or</Text>
        <View className="h-hairline flex-1 bg-border" />
      </View>
      <Input value={email} onChangeText={setEmail} placeholder="Email" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="username" autoComplete="email" accessibilityLabel="Email" />
      <Input value={password} onChangeText={setPassword} placeholder="Password" secureTextEntry textContentType="password" autoComplete="current-password" accessibilityLabel="Password" onSubmitEditing={submit} returnKeyType="go" />
      {problem ? (
        <Text accessibilityLiveRegion="polite" className="text-[15px] text-destructive">
          {problem}
        </Text>
      ) : null}
      <Button disabled={busy !== null} onPress={submit}>
        {busy === "password" ? "Signing in…" : "Sign in"}
      </Button>
    </View>
  );
}
