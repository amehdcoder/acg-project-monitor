// Taking, keeping and reading pictures on this phone. A picture is shrunk as soon as it is taken, kept in the
// app's own files so it survives without signal, and removed once its entry is sent or deleted.
import { requireOptionalNativeModule } from "expo";
import { Directory, File, Paths } from "expo-file-system";
import * as Crypto from "expo-crypto";
import { Platform } from "react-native";

import { imageOf, LONG_EDGE, MAX_IMAGE_CHARS, shrinkTo, SMALL_EDGE, type LocalPhoto } from "./photos-core";

// A version of the app made before pictures were added has neither module; loading them there would close the app.
const present = Platform.OS === "web" || (!!requireOptionalNativeModule("ExponentImagePicker") && !!requireOptionalNativeModule("ExpoImageManipulator"));
const Picker = present ? (require("expo-image-picker") as typeof import("expo-image-picker")) : null;
const Manipulator = present ? (require("expo-image-manipulator") as typeof import("expo-image-manipulator")) : null;

export const photosAvailable = present;

export type PhotoSource = "camera" | "library";
export type PhotoResult = { photo: LocalPhoto } | { problem: string } | { cancelled: true };

const folder = () => new Directory(Paths.document, "photos");
const fileOf = (id: string) => new File(folder(), `${id}.jpg`);

/** What an image view shows for a kept picture. */
export function photoUri(photo: LocalPhoto): string {
  return photo.data ?? fileOf(photo.id).uri;
}

async function shrink(uri: string, width: number, height: number, edge: number, compress: number): Promise<string | null> {
  if (!Manipulator) return null;
  const context = Manipulator.ImageManipulator.manipulate(uri);
  const size = shrinkTo(width, height, edge);
  if (size) context.resize(size);
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: Manipulator.SaveFormat.JPEG, compress, base64: true });
  return saved.base64 ?? null;
}

/** Takes a picture with the camera or picks one already on the phone. The camera is asked for only here. */
export async function capturePhoto(source: PhotoSource): Promise<PhotoResult> {
  if (!Picker) return { problem: "Pictures are not available in this version of the app. Update the app to attach one." };
  try {
    if (source === "camera" && Platform.OS !== "web") {
      const permission = await Picker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        return { problem: "Camera access is off for Amehnities. Allow it in the phone's settings, or choose a picture instead." };
      }
    }
    const options = { mediaTypes: ["images" as const], quality: 1, exif: false };
    const picked = source === "camera" ? await Picker.launchCameraAsync(options) : await Picker.launchImageLibraryAsync(options);
    const asset = picked.canceled ? undefined : picked.assets[0];
    if (!asset) return { cancelled: true };
    let image = await shrink(asset.uri, asset.width, asset.height, LONG_EDGE, 0.6);
    if (image && image.length > MAX_IMAGE_CHARS) image = await shrink(asset.uri, asset.width, asset.height, SMALL_EDGE, 0.45);
    if (!image || image.length > MAX_IMAGE_CHARS) return { problem: "That picture could not be prepared. Try another one." };
    const id = Crypto.randomUUID();
    if (Platform.OS === "web") return { photo: { id, data: `data:image/jpeg;base64,${image}` } };
    const directory = folder();
    if (!directory.exists) directory.create({ intermediates: true, idempotent: true });
    const file = fileOf(id);
    if (!file.exists) file.create();
    await file.write(image, { encoding: "base64" });
    return { photo: { id } };
  } catch {
    return { problem: source === "camera" ? "The camera could not be opened. Choose a picture instead." : "The picture could not be opened. Try again." };
  }
}

/** The picture as it is sent, or null when it is no longer on this phone. */
export async function readPhoto(photo: LocalPhoto): Promise<string | null> {
  if (photo.data) return imageOf(photo.data);
  if (Platform.OS === "web") return null;
  try {
    const file = fileOf(photo.id);
    return file.exists ? await file.base64() : null;
  } catch {
    return null;
  }
}

/** Removes pictures that are no longer needed: replaced, removed, sent or deleted with their entry. */
export function forgetPhotos(photos: readonly LocalPhoto[] | null | undefined): void {
  if (!photos || Platform.OS === "web") return;
  for (const photo of photos) {
    try {
      const file = fileOf(photo.id);
      if (file.exists) file.delete();
    } catch {
      // Left in place; nothing points at it any more.
    }
  }
}
