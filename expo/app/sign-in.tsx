import { Image } from "expo-image";
import { router } from "expo-router";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SignInForm } from "@/components/sign-in-form";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";

/** Shown once per phone: after signing in, the app opens straight to Forms, with or without a connection. */
export default function SignInScreen() {
  const insets = useSafeAreaInsets();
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
        <SignInForm />
        <View className="gap-stack pt-group">
          <Text className="text-center text-[15px] text-muted-foreground">No account? A supervisor can give you a project QR code or project code.</Text>
          <Button variant="tinted" onPress={() => router.push("/use-project-code")}>
            Join a project with a code
          </Button>
        </View>
        <Text className="pt-inset text-center text-[13px] text-muted-foreground">
          You sign in once, with a connection. After that this phone stays signed in and opens without one. Use the same account as Amehnities on the web.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
