import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import * as XLSX from "xlsx";

type Row = Record<string, any>;
const db: { rows: Row[]; admin: boolean } = { rows: [], admin: true };
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ upsert: (rows: Row[]) => ({ select: async () => {
    if (!db.admin) return { data: null, error: { code: "42501", message: "row-level security" } };
    for (const r of rows) {
      const old = db.rows.find((x) => x["state"] === r["state"] && x["lga"] === r["lga"] && x["survey_year"] === r["survey_year"] && x["survey_type"] === r["survey_type"]);
      if (old) Object.assign(old, r); else db.rows.push({ id: `s${db.rows.length + 1}`, ...r });
    }
    return { data: rows.map((_, i) => ({ id: `x${i}` })), error: null };
  } }) }) },
}));

import TrachomaSurveyUpload from "./TrachomaSurveyUpload";

function workbook(): File {
  const ws = XLSX.utils.aoa_to_sheet([
    ["Explanatory notes"], [],
    ["EU", "Country", "Admin1\ne.g. Region, State", "Admin2\ne.g. District, LGA, Zone", "Survey type1,2", "Completion date3", "Age-adjusted TF prevalence", "Age- and gender-adjusted TT unknown to the health system4 prevalence"],
    ["20017", "Nigeria", "Yobe", "Geidan", "baseline v1", new Date(Date.UTC(2017, 7, 30, 12)), 0.230553155, 0.012653145],
    ["82229", "Nigeria", "Yobe", "Machina", "impact v3", new Date(Date.UTC(2025, 5, 16, 12)), 0.138923059, 0.00533176348],
    ["80365", "Nigeria", "Yobe", "Machina", "impact v1", new Date(Date.UTC(2017, 8, 18, 12)), 0.289602506, 0.019703931],
  ], { cellDates: true });
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Key Results");
  const bytes = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  const f = new File([bytes], "ng_yobe-keyresults.xlsx");
  if (!f.arrayBuffer) (f as any).arrayBuffer = async () => bytes;
  return f;
}
const existing = [{ id: "e1", state: "Yobe", lga: "Machina", survey_year: 2017, survey_type: "impact", tf_prevalence: 28.96, tt_prevalence: 1.97 }, { id: "e2", state: "YOBE", lga: "machina", survey_year: 2025, survey_type: "impact", tf_prevalence: 12, tt_prevalence: null }];
const mount = (onClose = vi.fn()) => { render(<QueryClientProvider client={new QueryClient()}><TrachomaSurveyUpload open onClose={onClose} existing={existing} /></QueryClientProvider>); return onClose; };
const choose = () => fireEvent.change(screen.getByLabelText("Prevalence results file"), { target: { files: [workbook()] } });

describe("uploading a prevalence results file", () => {
  beforeEach(() => { db.rows = existing.map((r) => ({ ...r })); db.admin = true; });

  it("recognises the columns, previews each survey and saves only new or changed ones", async () => {
    const onClose = mount();
    choose();
    expect(await screen.findByText(/Recognised 3 surveys for 2 LGAs/, {}, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByText("23.06%")).toBeInTheDocument();
    expect(screen.getByText("(file: Geidan)", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("Already recorded")).toBeInTheDocument();
    expect(screen.getByText("Updates existing")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save 2 surveys" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(db.rows).toHaveLength(3);
    expect(db.rows.find((r) => r["id"] === "e2")).toMatchObject({ state: "YOBE", lga: "machina", tf_prevalence: 13.89, tt_prevalence: 0.533 });
    expect(db.rows[2]).toMatchObject({ state: "Yobe", lga: "Geidam", survey_year: 2017, survey_type: "baseline", tf_prevalence: 23.06, tt_prevalence: 1.265 });
    expect(db.rows[2]).not.toHaveProperty("mda_rounds_since");
  }, 15000);

  it("tells a regular user that only administrators can upload", async () => {
    db.admin = false;
    const onClose = mount();
    choose();
    fireEvent.click(await screen.findByRole("button", { name: "Save 2 surveys" }, { timeout: 8000 }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Only administrators/);
    expect(onClose).not.toHaveBeenCalled();
    expect(db.rows).toHaveLength(2);
  }, 15000);
});
