import { describe, expect, it, vi } from "vitest";
import { pointImageryPopup } from "./checklistPointImagery";

describe("captured map point imagery", () => {
  it("opens the exact GPS and recorded accuracy, without inventing geography", () => {
    const open = vi.fn();
    const root = pointImageryPopup("<strong>Field details</strong>", [{ lat: 12.123456, lng: 8.654321, accuracy: 9 }], open);
    root.querySelector<HTMLButtonElement>(".checklist-imagery-launch")!.click();
    expect(open).toHaveBeenCalledWith({ lat: 12.123456, lng: 8.654321, accuracy: 9 });
    expect(root.textContent).toContain("Field details");
  });
  it("selects original captures rather than a cluster centre, with bounded paging", () => {
    const sources = Array.from({ length: 25 }, (_, i) => ({ lat: 12 + i / 1000, lng: 8 + i / 1000, community: i === 24 ? '<img src=x onerror=alert(1)>' : `Capture ${i}` }));
    const open = vi.fn();
    const root = pointImageryPopup("Cluster", sources, open);
    expect(root.querySelectorAll("option")).toHaveLength(12);
    const next = [...root.querySelectorAll("button")].find(button => button.textContent === "Next captures")!;
    next.click(); next.click();
    expect(root.querySelectorAll("option")).toHaveLength(1);
    expect(root.querySelector("img")).toBeNull();
    root.querySelector<HTMLButtonElement>(".checklist-imagery-launch")!.click();
    expect(open).toHaveBeenCalledWith({ ...sources[24], accuracy: null });
    expect(next.disabled).toBe(true);
  });
  it("opens the chosen capture on the current page", () => {
    const open = vi.fn();
    const root = pointImageryPopup("Cluster", [{ lat: 12, lng: 8 }, { lat: 12.001, lng: 8.002 }], open);
    const select = root.querySelector("select")!;
    select.value = "1"; select.dispatchEvent(new Event("change"));
    root.querySelector<HTMLButtonElement>(".checklist-imagery-launch")!.click();
    expect(open).toHaveBeenCalledWith({ lat: 12.001, lng: 8.002, accuracy: null });
  });
  it("does not offer an aggregate centre as a captured GPS when sources are absent", () => {
    const root = pointImageryPopup("Overview", [], vi.fn());
    expect(root.querySelector("button")).toBeNull();
  });
});