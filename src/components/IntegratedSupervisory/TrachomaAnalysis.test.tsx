import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

type Row = Record<string, any>;
const db: { rows: Row[]; admin: boolean } = { rows: [], admin: false };

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => {
  const chain = (exec: (f?: any) => any) => {
    const filters: [string, any][] = [];
    const c: any = {
      select: () => c, order: () => c,
      eq: (k: string, v: any) => { filters.push([k, v]); return c; },
      range: () => c,
      then: (res: any, rej: any) => Promise.resolve(exec.call(null, filters)).then(res, rej),
    };
    return c;
  };
  return {
    supabase: {
      auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
      rpc: async () => ({ data: db.admin, error: null }),
      from: () => ({
        select: () => chain(() => ({ data: db.rows.map((r) => ({ ...r })), error: null })),
        insert: (row: Row) => chain(() => {
          if (!db.admin) return { data: null, error: { code: "42501", message: "new row violates row-level security policy" } };
          if (db.rows.some((r) => r.state === row.state && r.lga === row.lga && r.survey_year === row.survey_year && r.survey_type === row.survey_type)) return { data: null, error: { code: "23505", message: "dup" } };
          const r = { id: `s${db.rows.length + 1}`, ...row }; db.rows.push(r); return { data: [{ id: r.id }], error: null };
        }),
        update: (patch: Row) => { const c = chain((f: any) => { if (!db.admin) return { data: [], error: null }; const r = db.rows.find((x) => x.id === f[0][1]); Object.assign(r, patch); return { data: [{ id: r.id }], error: null }; }); return c; },
        delete: () => chain((f: any) => { if (!db.admin) return { data: [], error: null }; db.rows = db.rows.filter((x) => x.id !== f[0][1]); return { data: [{ id: f[0][1] }], error: null }; }),
      }),
    },
  };
});

import TrachomaAnalysis from "./TrachomaAnalysis";

const respondents: any[] = ["Dala", "Ungogo"].map((lga) => ({ State: "Kano", LGA: lga, MDA_Campaign_Type: "trachoma", swallow: "Swallowed_all_offered_1", fc_n: 2, fc_face_known: 2, fc_clean_face: 1 }));
const mount = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><TrachomaAnalysis respondents={respondents} /></QueryClientProvider>);
const set = (label: RegExp | string, v: string) => fireEvent.change(screen.getByLabelText(label), { target: { value: v } });

describe("TF/TT survey form", () => {
  beforeEach(() => { db.rows = []; db.admin = false; vi.spyOn(window, "confirm").mockReturnValue(true); });

  it("administrator records, edits and deletes surveys, with validation", async () => {
    db.admin = true;
    mount();
    fireEvent.click(await screen.findByRole("button", { name: /Record TF\/TT survey/ }));
    set("State", "Kano"); set("LGA", "Dala"); set("Survey year", "2024");
    fireEvent.click(screen.getByRole("button", { name: "Save survey" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Enter TF and\/or TT/);
    set(/TF prevalence/, "9.6"); set("95% CI low", "12"); set("95% CI high", "7");
    fireEvent.click(screen.getByRole("button", { name: "Save survey" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/lower confidence limit/);
    set("95% CI low", "7"); set("95% CI high", "12.5"); set(/TT prevalence/, "0.28");
    fireEvent.click(screen.getByRole("button", { name: "Save survey" }));
    await waitFor(() => expect(db.rows).toHaveLength(1));
    expect(db.rows[0]).toMatchObject({ lga: "Dala", tf_prevalence: 9.6, tt_prevalence: 0.28, tf_ci_low: 7, mda_rounds_since: null });

    // TT-only survey for another LGA (missing TF is allowed)
    fireEvent.click(screen.getByRole("button", { name: /Record TF\/TT survey/ }));
    expect(screen.getByLabelText("LGA")).toHaveValue("");
    set("State", "Kano"); set("LGA", "Ungogo"); set(/TT prevalence/, "0.15");
    fireEvent.click(screen.getByRole("button", { name: "Save survey" }));
    await waitFor(() => expect(db.rows).toHaveLength(2));
    expect(db.rows[1].tf_prevalence).toBeNull();

    // duplicate is refused with a clear message
    fireEvent.click(screen.getByRole("button", { name: /Record TF\/TT survey/ }));
    set("State", "Kano"); set("LGA", "Dala"); set("Survey year", "2024"); set(/TF prevalence/, "5");
    fireEvent.click(screen.getByRole("button", { name: "Save survey" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/already exists/);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    fireEvent.click(await screen.findByRole("button", { name: "Edit Dala 2024" }));
    expect(screen.getByLabelText(/TF prevalence/)).toHaveValue(9.6);
    expect(screen.getByLabelText(/Actual MDA rounds/)).toHaveValue(null);
    set(/Actual MDA rounds/, "2.5");
    fireEvent.click(screen.getByRole("button", { name: "Save survey" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/whole number from 0 to 30/);
    set(/Actual MDA rounds/, "0"); set(/TF prevalence/, "8.9");
    fireEvent.click(screen.getByRole("button", { name: "Save survey" }));
    await waitFor(() => expect(db.rows[0].tf_prevalence).toBe(8.9));
    expect(db.rows[0].mda_rounds_since).toBe(0);

    fireEvent.click(await screen.findByRole("button", { name: "Remove Ungogo 2026".replace("2026", String(new Date().getFullYear())) }));
    await waitFor(() => expect(db.rows).toHaveLength(1));
  });

  it("regular user sees surveys but cannot record, edit or delete", async () => {
    db.rows = [{ id: "s1", state: "Kano", lga: "Dala", survey_year: 2024, survey_type: "impact", tf_prevalence: 9.6, tt_prevalence: 0.28 }];
    mount();
    const list = await screen.findByText(/Recorded TF \/ TT surveys/);
    await waitFor(() => expect(within(list.parentElement!).getByText("9.6%")).toBeInTheDocument());
    expect(within(list.parentElement!).getByText("Unknown")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Record TF\/TT survey/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Edit Dala/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Remove Dala/ })).toBeNull();
  });
});
