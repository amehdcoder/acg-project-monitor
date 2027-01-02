// The phone's position, asked for only when a form or a registration needs it.
import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

export interface Position {
  lat: number;
  lng: number;
  accuracy: number | null;
}

// A build made before location was added has no native module; loading the package there would close the app.
const present = Platform.OS === "web" || !!requireOptionalNativeModule("ExpoLocation");
const Location = present ? (require("expo-location") as typeof import("expo-location")) : null;

export const locationAvailable = present;

export type LocationResult = { position: Position } | { problem: string };

export async function capturePosition(): Promise<LocationResult> {
  if (!Location) return { problem: "Location is not available in this version of the app. Update the app to capture it." };
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) {
      return { problem: "Location access is off for Amehnities. Turn it on in the phone's settings to capture where you are." };
    }
    const fix = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    return {
      position: { lat: fix.coords.latitude, lng: fix.coords.longitude, accuracy: fix.coords.accuracy ?? null },
    };
  } catch {
    return { problem: "The phone could not find your position. Move to open sky and try again." };
  }
}

export function describePosition(position: Position): string {
  const where = `${position.lat.toFixed(5)}, ${position.lng.toFixed(5)}`;
  return position.accuracy === null ? where : `${where} (within ${Math.round(position.accuracy)} m)`;
}

/**
 * Follows the phone's position while the app is open, for a live location in chat. Returns how to stop, or why it
 * could not start.
 */
export async function followPosition(onFix: (position: Position) => void): Promise<{ stop: () => void } | { problem: string }> {
  if (!Location) return { problem: "Location is not available in this version of the app. Update the app to share it." };
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) return { problem: "Location access is off for Amehnities. Turn it on in the phone's settings to share where you are." };
    const watch = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 15_000, distanceInterval: 15 }, (fix) =>
      onFix({ lat: fix.coords.latitude, lng: fix.coords.longitude, accuracy: fix.coords.accuracy ?? null }),
    );
    return { stop: () => watch.remove() };
  } catch {
    return { problem: "The phone could not follow your position. Move to open sky and try again." };
  }
}
