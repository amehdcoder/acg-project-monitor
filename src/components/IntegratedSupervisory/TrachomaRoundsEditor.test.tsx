import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const db: { updates: Record<string, any>; admin: boolean } = { updates: {}, admin: true };
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ update: (patch: any) => ({ eq: (_k: string, id: string) => ({ select: async () => {
    if (!db.admin) return { data: [], error: null };
    db.updates[id] = patch.mda_rounds_since; return { data: [{ id }], error: null };
  } }) }) }) },
}));
import TrachomaRoundsEditor from "./TrachomaRoundsEditor";

const sv = (id: string, lga: string, year: number, tf: number, rounds: number | null = null) => ({ id, state: "Yobe", lga, survey_year: year, survey_type: "impact", tf_prevalence: tf, tt_prevalence: null, mda_rounds_since: rounds });
const surveys = [sv("m17", "Machina", 2017, 28.96), sv("m22", "Machina", 2022, 7.21), sv("m25", "Machina", 2025, 13.89), sv("y17", "Yusufari", 2017, 26.12), sv("y22", "Yusufari", 2022, 10.55, 3), sv("b23", "Bade", 2023, 3.41)];
const mount = () => { const onClose = vi.fn(); render(<QueryClientProvider client={new QueryClient()}><TrachomaRoundsEditor open onClose={onClose} surveys={surveys} /></QueryClientProvider>); return onClose; };
const box = (name: string) => screen.getByLabelText(name) as HTMLInputElement;

describe("entering MDA rounds between TF surveys", () => {
  beforeEach(() => { db.updates = {}; db.admin = true; });

  it("records actual counts, preserves unknowns and saves only what changed", async () => {
    const onClose = mount();
    expect(box("Rounds for Yusufari 2017 to 2022").value).toBe("3");
    expect(box("Rounds for Machina 2017 to 2022").value).toBe("");
    expect(box("Rounds for Machina 2017 to 2022").placeholder).toBe("Unknown");
    expect(screen.queryByRole("button", { name: /Fill empty with WHO schedule/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Unknown (2)" })).toBeInTheDocument();
    expect(screen.queryByLabelText(/Rounds for Bade/)).toBeNull();
    expect(screen.getByRole("button", { name: /Save/ })).toBeDisabled();

    fireEvent.change(box("Rounds for Machina 2017 to 2022"), { target: { value: "2.5" } });
    fireEvent.click(screen.getByRole("button", { name: "Save 1 change" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/whole number/);

    fireEvent.change(box("Rounds for Machina 2017 to 2022"), { target: { value: "4" } });
    fireEvent.change(box("Rounds for Machina 2022 to 2025"), { target: { value: "1" } });
    expect(box("Rounds for Machina 2017 to 2022").value).toBe("4");
    fireEvent.change(box("Rounds for Yusufari 2017 to 2022"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save 3 changes" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(db.updates).toEqual({ m22: 4, m25: 1, y22: null });
  });

  it("tells a regular user the rounds were not saved", async () => {
    db.admin = false;
    const onClose = mount();
    fireEvent.change(box("Rounds for Machina 2017 to 2022"), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: "Save 1 change" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Only administrators/);
    expect(onClose).not.toHaveBeenCalled();
  });
});
