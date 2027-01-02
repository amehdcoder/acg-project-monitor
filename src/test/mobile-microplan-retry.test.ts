import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ post: vi.fn(), active: vi.fn(), rows: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("@/lib/api-route", () => ({
  apiGet: (options: unknown) => options,
  apiPost: (options: unknown) => { mocks.post(options); return options; },
  apiHandlers: (...operations: unknown[]) => operations,
  apiError: (status: number, message: string) => Object.assign(new Error(message), { status }),
}));
vi.mock("@/lib/api-schemas/mobile-access.server", () => ({ requireActiveAccount: mocks.active }));
vi.mock("@/lib/api-schemas/mobile-microplan.server", () => ({ microplanProjects: vi.fn() }));
vi.mock("@/lib/api-schemas/mobile-microplan", async (original) => ({
  ...await original<typeof import("@/lib/api-schemas/mobile-microplan")>(),
  toMicroplanRows: mocks.rows,
}));
import "@/routes/api/public/mobile/microplan/index";
import { microplanRowIds } from "@/lib/api-schemas/mobile-microplan";

const input = { projectId: "33333333-3333-4333-8333-333333333333", entryId: "22222222-2222-4222-8222-222222222222", answers: { repeat_entry: "correction" }, completedAt: "2027-01-02T08:00:00Z" };
const userId = "11111111-1111-4111-8111-111111111111";
type Handler = (context: { input: typeof input; userId: string; supabase: unknown }) => Promise<unknown>;
const handler = (mocks.post.mock.calls[0]?.[0] as { handler: Handler }).handler;
const base = { year_of_microplanning: 2027, campaign_type: "ntd", mda_type: "trachoma", state: "Kano", lga: "Dala", flhf_name: "Dala PHC", community_name: "Gwammaja", cdd_details: [] };

function client(savedReads: string[][], insertErrors: unknown[] = [], readError: unknown = null) {
  let readAt = 0;
  let insertAt = 0;
  const eq = vi.fn(async () => ({ data: (savedReads[readAt++] ?? []).map((id) => ({ id })), error: readError }));
  const insert = vi.fn(async (_rows: Record<string, unknown>[]) => ({ error: insertErrors[insertAt++] ?? null }));
  const rpc = vi.fn(async () => ({ data: [{ at: 0, id: "original", exact: true, blocked: false, flhf_name: "Dala PHC", community_name: "Gwammaja", settlement_name: null, created_at: "2027-01-01T00:00:00Z" }], error: null }));
  const supabase = { from: () => ({ select: () => ({ in: () => ({ eq }) }), insert }), rpc };
  return { supabase, insert, rpc, eq };
}

beforeEach(() => {
  mocks.active.mockResolvedValue(undefined);
  mocks.rows.mockReturnValue([{ ...base, settlement_name: "" }, { ...base, settlement_name: "Arewa" }]);
});

describe("phone correction resend", () => {
  it("reapplies a deleted correction ID while skipping an already saved new settlement", async () => {
    const ids = await microplanRowIds(input.entryId, 2);
    const db = client([[ids[1]!]]);
    expect(await handler({ input, userId, supabase: db.supabase })).toEqual({ id: input.entryId, alreadySent: true });
    expect(db.insert.mock.calls[0]?.[0]).toEqual([expect.objectContaining({ id: input.entryId, extra_metadata: expect.objectContaining({ ame_correction: { of: "original" } }) })]);
    expect(db.eq).toHaveBeenCalledWith("created_by", userId);
  });
  it("acknowledges a completely saved form without checking for repeats again", async () => {
    const ids = await microplanRowIds(input.entryId, 2);
    const db = client([ids]);
    expect(await handler({ input, userId, supabase: db.supabase })).toEqual({ id: input.entryId, alreadySent: true });
    expect(db.insert).not.toHaveBeenCalled();
    expect(db.rpc).not.toHaveBeenCalled();
  });
  it("resumes after a concurrent send saves the settlement", async () => {
    const ids = await microplanRowIds(input.entryId, 2);
    const db = client([[], [ids[1]!]], [{ code: "23505" }]);
    expect(await handler({ input, userId, supabase: db.supabase })).toEqual({ id: input.entryId, alreadySent: true });
    expect(db.insert).toHaveBeenCalledTimes(2);
    expect(db.insert.mock.calls[1]?.[0]).toEqual([expect.objectContaining({ id: input.entryId })]);
  });
  it("never accepts conflicting IDs not owned by this account", async () => {
    const db = client([[], []], [{ code: "23505" }, { code: "23505" }]);
    await expect(handler({ input, userId, supabase: db.supabase })).rejects.toMatchObject({ status: 409 });
  });
  it("does not insert after an ownership read failure", async () => {
    const db = client([], [], { code: "08006" });
    await expect(handler({ input, userId, supabase: db.supabase })).rejects.toEqual({ code: "08006" });
    expect(db.insert).not.toHaveBeenCalled();
  });
});