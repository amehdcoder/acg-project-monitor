import { requireOptionalNativeModule } from "expo";
import { useEffect, useRef, useState } from "react";
import { Platform, View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";

// A version of the app made before scanning was added has no camera module; loading the package there would close the app.
const present = Platform.OS === "web" || !!requireOptionalNativeModule("ExpoCamera");
const Camera = present ? (require("expo-camera") as typeof import("expo-camera")) : null;

export const scannerAvailable = present;

function Note({ children }: { children: string }) {
  return (
    <Text accessibilityLiveRegion="polite" className="text-[15px] text-muted-foreground">
      {children}
    </Text>
  );
}

function Live({ camera, onScanned }: { camera: typeof import("expo-camera"); onScanned: (text: string) => void }) {
  const [permission, request] = camera.useCameraPermissions();
  const [failed, setFailed] = useState(false);
  const read = useRef(false);

  // The camera is asked for only here, after the person chose to scan.
  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) void request();
  }, [permission?.granted, permission?.canAskAgain]);

  if (!permission) return <View className="aspect-square w-full rounded-card bg-muted" />;
  if (!permission.granted) {
    return (
      <View className="gap-stack">
        <Note>Camera access is off for Amehnities. Allow it to scan a patient card, or type the case number below.</Note>
        {permission.canAskAgain ? (
          <View className="flex-row">
            <Button variant="tinted" onPress={() => void request()}>
              Allow camera
            </Button>
          </View>
        ) : null}
      </View>
    );
  }
  if (failed) return <Note>The camera could not be started on this device. Type the case number below.</Note>;
  const { CameraView } = camera;
  return (
    <View className="gap-stack">
      <View className="aspect-square w-full overflow-hidden rounded-card bg-muted">
        <CameraView
          style={{ flex: 1 }}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ["qr", "code128"] }}
          onMountError={() => setFailed(true)}
          onBarcodeScanned={({ data }) => {
            // One reading is enough; the camera keeps reporting the same card many times a second.
            if (read.current || !data) return;
            read.current = true;
            onScanned(data);
          }}
        />
      </View>
      <Note>Hold the QR code or the barcode on the card inside the square.</Note>
    </View>
  );
}

/** A live camera that reads the QR code or barcode on a patient card and reports its text once. */
export function CardScanner({ onScanned }: { onScanned: (text: string) => void }) {
  if (!Camera) return <Note>Scanning is not available in this version of the app. Update the app, or type the case number below.</Note>;
  return <Live camera={Camera} onScanned={onScanned} />;
}
