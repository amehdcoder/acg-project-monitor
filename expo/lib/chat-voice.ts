// Voice notes and copying need parts of the app that versions made before them do not have; loading them there
// would close the app, so each is loaded only when its native part is present.
import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

const audioPresent = Platform.OS === "web" || !!requireOptionalNativeModule("ExpoAudio");
/** The recorder and the player for voice notes, or null in a version of the app made before them. */
export const Voice = audioPresent ? (require("../components/chat/voice") as typeof import("../components/chat/voice")) : null;

const clipboardPresent = Platform.OS === "web" || !!requireOptionalNativeModule("ExpoClipboard");
const Clipboard = clipboardPresent ? (require("expo-clipboard") as typeof import("expo-clipboard")) : null;
export const copyAvailable = clipboardPresent;

export async function copyText(text: string): Promise<boolean> {
  if (!Clipboard) return false;
  try {
    return await Clipboard.setStringAsync(text);
  } catch {
    return false;
  }
}
