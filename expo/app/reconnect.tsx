import { router } from "expo-router";
import { KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SignInForm } from "@/components/sign-in-form";
import { Text } from "@/components/ui/Text";
import { useSession } from "@/lib/session";

/** Reached only when the server has stopped accepting this phone's stored sign-in. Saved work is untouched. */
export default function ReconnectScreen() {
  const insets = useSafeAreaInsets();
  const { email } = useSession();
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        className="bg-background"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, gap: 20, paddingHorizontal: 20, paddingTop: 16, paddingBottom: insets.bottom + 32, width: "100%", maxWidth: 480, alignSelf: "center" }}
      >
        <Text className="text-[17px]">
          The server no longer accepts the sign-in kept on this phone{email ? ` for ${email}` : ""}. This happens after a password change or when the account is signed out everywhere.
        </Text>
        <Text className="text-[15px] text-muted-foreground">Your forms, drafts and unsent entries are still here. Confirm the account to send and download again.</Text>
        <SignInForm onDone={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
