import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PromisConnector from "./PromisConnector";

describe("ProMIS prerequisites", () => {
  it("never enables authentication before the provider interface is configured", () => {
    render(<PromisConnector />);
    expect(screen.getByRole("button", { name: "Connect with Microsoft Entra ID" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /Direct ProMIS access/ }));
    expect(screen.getByRole("button", { name: "Connect with ProMIS" })).toBeDisabled();
    expect(screen.queryByLabelText(/password|token/i)).not.toBeInTheDocument();
  });

  it("blocks mirroring and synchronization without an authorized connection", () => {
    render(<PromisConnector />);
    fireEvent.click(screen.getByRole("button", { name: "Open workspace" }));
    expect(screen.getByRole("button", { name: "Mirror to Amehnities" })).toBeDisabled();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Sync activity" }));
    expect(screen.getByRole("button", { name: "Force Full Sync Now" })).toBeDisabled();
    expect(screen.getByRole("switch", { name: "Automatic real-time sync" })).toBeDisabled();
    expect(screen.getByRole("switch", { name: "Automatic real-time sync" })).not.toBeChecked();
  });
});