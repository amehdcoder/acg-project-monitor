// Opens a link outside the app: a map, a calendar, a web page.
import * as Linking from "expo-linking";

export function openLink(url: string): void {
  Linking.openURL(url).catch(() => undefined);
}
