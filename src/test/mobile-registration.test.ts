import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  post: vi.fn(),
  active: vi.fn(),
  access: vi.fn(),
  setup: vi.fn(),
  facilities: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("@/lib/api-route", () => ({
  apiGet: (options: unknown) => options,
  apiPost: (options: unknown) => { mocks.post(options); return options; },
  apiHandlers: (...operations: unknown[]) => operations,
  apiError: (status: number, message: string) => Object.assign(new Error(message), { status }),
}));
vi.mock("@/lib/api-schemas/mobile-access.server", () => ({ requireActiveAccount: mocks.active }));
vi.mock("@/lib/api-schemas/mobile-records.server", () => ({
  loadRecordsAccess: mocks.access,
  loadRecordsSetup: mocks.setup,
  registrationFacilities: mocks.facilities,
}));
import "@/routes/api/public/mobile/records/index";

const input = { projectId: "project", id: "person", answers: { full_name: "Registration check" } };
const row = {
  id: "person", case_id: "FAC-001", full_name: "Registration check", status: "active",
  risk_level: null, village: null, ward: null, lga: null, state: null,
  next_follow_up_date: null, updated_at: "2026-12-27T08:00:00Z",
};
const registration = mocks.post.mock.calls[0]?.[0] as {
  handler: (context: { input: typeof input; supabase: unknown; userId: string }) => Promise<unknown>;
};

function client(existing = false, insertError: unknown = null, readError: unknown = null) {
  let inserted = false;
  const insert = vi.fn(async () => { inserted = !insertError; return { error: insertError }; });
  const single = vi.fn(async () => {
    expect(inserted).toBe(true);
    return { data: readError ? null : row, error: readError };
  });
  const select = vi.fn(() => ({ eq: vi.fn(() => ({
    maybeSingle: vi.fn(async () => ({ data: existing ? row : null, error: null })), single,
  })) }));
  return { from: vi.fn(() => ({ select, insert })), rpc: vi.fn(async () => ({ data: "FAC-001", error: null })), insert, single };
}

beforeEach(() => {
  mocks.active.mockResolvedValue(undefined);
  mocks.setup.mockResolvedValue({ moduleId: "module", projectId: "project", statuses: [{ value: "active" }] });
  mocks.access.mockResolvedValue({ access: { register: true } });
  mocks.facilities.mockReturnValue({ facilities: [], facilityRequired: false });
});

describe("mobile beneficiary registration", () => {
  it.each(["facility manager", "administrator", "project member"])("inserts before a separate read for a %s", async (kind) => {
    if (kind === "facility manager") mocks.facilities.mockReturnValue({ facilities: [{ id: "facility" }], facilityRequired: true });
    const supabase = client();
    const result = await registration.handler({ input, supabase, userId: "caller" });
    expect(result).toMatchObject({ id: "person", caseId: "FAC-001", fullName: "Registration check" });
    expect(supabase.insert).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      id: "person", created_by: "caller", facility_id: kind === "facility manager" ? "facility" : null,
    }));
    expect(supabase.single).toHaveBeenCalledOnce();
  });

  it("returns the existing person on resend without another insert", async () => {
    const supabase = client(true);
    expect(await registration.handler({ input, supabase, userId: "caller" })).toMatchObject({ id: "person" });
    expect(supabase.insert).not.toHaveBeenCalled();
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it("does not read or report success when insertion fails", async () => {
    const error = { code: "42501" };
    const supabase = client(false, error);
    await expect(registration.handler({ input, supabase, userId: "caller" })).rejects.toEqual(error);
    expect(supabase.single).not.toHaveBeenCalled();
  });

  it("reports a separate read failure so the same saved id can be retried", async () => {
    const error = { code: "08006" };
    const supabase = client(false, null, error);
    await expect(registration.handler({ input, supabase, userId: "caller" })).rejects.toEqual(error);
    expect(supabase.insert).toHaveBeenCalledOnce();
  });
});