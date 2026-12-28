import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ post: vi.fn(), active: vi.fn(), access: vi.fn(), rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: mocks.rpc } }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("@/lib/api-route", () => ({
  apiPost: (options: unknown) => { mocks.post(options); return options; },
  apiHandlers: (...operations: unknown[]) => operations,
  apiError: (status: number, message: string) => Object.assign(new Error(message), { status }),
}));
vi.mock("@/lib/api-schemas/mobile-access.server", () => ({ requireActiveAccount: mocks.active }));
vi.mock("@/lib/api-schemas/mobile-records.server", () => ({ loadRecordsAccess: mocks.access }));
import "@/routes/api/public/mobile/photos/index";
import "@/routes/api/public/mobile/photos/attach";

const project = "11111111-1111-4111-8111-111111111111";
const record = "22222222-2222-4222-8222-222222222222";
const photo = "33333333-3333-4333-8333-333333333333";
const image = btoa(String.fromCharCode(0xff, 0xd8, 0xff, 0xe0) + "picture");
const input = { projectId: project, recordId: record, photoId: photo, image };
type Handler = (context: { input: typeof input; supabase: unknown; userId: string }) => Promise<{ path: string }>;
const handler = () => (mocks.post.mock.calls[0]?.[0] as { handler: Handler }).handler;
const path = `${project}/${record}/${photo}.jpg`;
type Attach = (context: { input: { projectId: string; recordId: string; kind: string; paths: string[] }; supabase: unknown; userId: string }) => Promise<{ attached: number }>;
const attach = () => (mocks.post.mock.calls[1]?.[0] as { handler: Attach }).handler;
const storage = (error: unknown) => {
  const upload = vi.fn().mockResolvedValue({ error });
  return { upload, supabase: { storage: { from: () => ({ upload }) } } };
};

describe("storing a picture from the phone", () => {
  beforeEach(() => mocks.access.mockResolvedValue({ access: { register: true, caseSearch: false } }));

  it("keeps it under the project and the record, as the signed-in person", async () => {
    const { upload, supabase } = storage(null);
    expect(await handler()({ input, supabase, userId: "u" })).toEqual({ path: `${project}/${record}/${photo}.jpg` });
    expect(upload).toHaveBeenCalledWith(`${project}/${record}/${photo}.jpg`, expect.any(Uint8Array), { contentType: "image/jpeg", upsert: false });
  });

  it("treats the same picture sent again as already kept", async () => {
    const { supabase } = storage({ message: "The resource already exists", statusCode: "409" });
    expect(await handler()({ input, supabase, userId: "u" })).toEqual({ path: `${project}/${record}/${photo}.jpg` });
  });

  it("refuses an account that may neither register nor document case search", async () => {
    mocks.access.mockResolvedValue({ access: { register: false, caseSearch: false } });
    const { upload, supabase } = storage(null);
    await expect(handler()({ input, supabase, userId: "u" })).rejects.toMatchObject({ status: 403 });
    expect(upload).not.toHaveBeenCalled();
  });

  it("refuses a file that is not a JPEG picture", async () => {
    const { upload, supabase } = storage(null);
    await expect(handler()({ input: { ...input, image: btoa("<script>not a picture</script>") }, supabase, userId: "u" })).rejects.toMatchObject({ status: 400 });
    expect(upload).not.toHaveBeenCalled();
  });

  it("says so when the storage rules refuse the account", async () => {
    const { supabase } = storage({ message: "new row violates row-level security policy", statusCode: "403" });
    await expect(handler()({ input, supabase, userId: "u" })).rejects.toMatchObject({ status: 403 });
  });
});

describe("naming stored pictures on their record", () => {
  beforeEach(() => {
    mocks.rpc.mockReset().mockResolvedValue({ error: null });
    mocks.access.mockResolvedValue({ access: { register: true, caseSearch: true } });
  });

  it("asks the database to attach them for the signed-in person", async () => {
    expect(await attach()({ input: { projectId: project, recordId: record, kind: "beneficiary", paths: [path] }, supabase: {}, userId: "u" })).toEqual({ attached: 1 });
    expect(mocks.rpc).toHaveBeenCalledWith("attach_record_photos", { _uid: "u", _kind: "beneficiary", _record: record, _paths: [path] });
  });

  it("refuses a picture stored for another record", async () => {
    const other = `${project}/${photo}/${photo}.jpg`;
    await expect(attach()({ input: { projectId: project, recordId: record, kind: "casesearch", paths: [other] }, supabase: {}, userId: "u" })).rejects.toMatchObject({ status: 400 });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("refuses a second photograph on a registration", async () => {
    await expect(attach()({ input: { projectId: project, recordId: record, kind: "beneficiary", paths: [path, path] }, supabase: {}, userId: "u" })).rejects.toMatchObject({ status: 400 });
  });

  it("refuses an account that may not record that kind of entry", async () => {
    mocks.access.mockResolvedValue({ access: { register: true, caseSearch: false } });
    await expect(attach()({ input: { projectId: project, recordId: record, kind: "casesearch", paths: [path] }, supabase: {}, userId: "u" })).rejects.toMatchObject({ status: 403 });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("refuses someone who did not create the record", async () => {
    mocks.rpc.mockResolvedValue({ error: { code: "42501", message: "no" } });
    await expect(attach()({ input: { projectId: project, recordId: record, kind: "beneficiary", paths: [path] }, supabase: {}, userId: "u" })).rejects.toMatchObject({ status: 403 });
  });
});
