import { describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import EyeGpsCapture from "./EyeGpsCapture";
import { useEyeGpsCapture } from "./useEyeGpsCapture";
import type { EyeGps } from "@/lib/eyeReport/gps";

vi.mock("@/lib/gps/gpsWarmer", () => ({ getWarmFix: () => null }));

function Form() {
  const [gps, setGps] = useState<EyeGps | null>(null);
  const [step, setStep] = useState(0);
  const capture = useEyeGpsCapture(setGps);
  return <div>
    <button onClick={() => setStep(1)}>Next</button>
    <output data-testid="saved">{gps ? `${gps.lat},${gps.accuracy}` : "none"}</output>
    {step === 0 && <EyeGpsCapture required value={gps} busy={capture.busy} error={capture.error} onCapture={capture.capture} onRemove={() => { capture.cancel(); setGps(null); }} />}
  </div>;
}

describe("Eye report GPS capture in the form", () => {
  it("keeps a fix that arrives after the reporter has moved to another step", async () => {
    let deliver: (p: GeolocationPosition) => void = () => undefined;
    Object.defineProperty(navigator, "geolocation", { configurable: true, value: {
      watchPosition: (ok: (p: GeolocationPosition) => void) => { deliver = ok; return 1; }, getCurrentPosition: () => undefined, clearWatch: () => undefined } });
    render(<Form />);
    act(() => screen.getByRole("button", { name: /Capture GPS/ }).click());
    expect(screen.getByRole("button", { name: /Capturing/ })).toBeDisabled();
    act(() => screen.getByRole("button", { name: "Next" }).click());
    expect(screen.queryByLabelText("Report GPS location")).toBeNull();
    act(() => deliver({ coords: { latitude: 11.75, longitude: 9.33, accuracy: 9 }, timestamp: Date.now() } as GeolocationPosition));
    await waitFor(() => expect(screen.getByTestId("saved")).toHaveTextContent("11.75,9"));
  });

  it("explains a refusal and saves nothing", async () => {
    Object.defineProperty(navigator, "geolocation", { configurable: true, value: {
      watchPosition: (_ok: unknown, bad: (e: GeolocationPositionError) => void) => { bad({ code: 1 } as GeolocationPositionError); return 1; }, getCurrentPosition: () => undefined, clearWatch: () => undefined } });
    render(<Form />);
    act(() => screen.getByRole("button", { name: /Capture GPS/ }).click());
    expect(await screen.findByRole("alert")).toHaveTextContent(/permission was denied/i);
    expect(screen.getByTestId("saved")).toHaveTextContent("none");
  });
});
