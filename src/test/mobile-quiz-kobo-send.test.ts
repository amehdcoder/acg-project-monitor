import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ update: vi.fn() }));
vi.mock("@/lib/api-schemas/mobile-access.server", () => ({ memberProjects: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: () => ({ update: (row: unknown) => ({ eq: (_: string, id: string) => mocks.update(row, id) }) }) },
}));
import { forwardKoboRow, sendToKobo } from "@/lib/api-schemas/mobile-quiz.server";

const config = { server_url: "https://kf.kobotoolbox.org", form_uid: "aForm", api_token: "secret" };
const payload = { Name: "amina_bello", "group_a/q1": "B", "meta/instanceID": "uuid:1", _uuid: "1" };
const answers = (...replies: (Response | Error)[]) => {
  const fetcher = vi.fn((_url: string, _init?: RequestInit) => {
    const next = replies.shift();
    return next instanceof Error || !next ? Promise.reject(next ?? new Error("no reply")) : Promise.resolve(next);
  });
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
};

describe("adding an app attempt to the Kobo form", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends the record the way KoboCollect does and counts taken or already held as sent", async () => {
    const fetcher = answers(new Response("", { status: 201 }), new Response("", { status: 202 }));
    expect(await sendToKobo(config, payload)).toEqual({ ok: true });
    expect(await sendToKobo(config, payload)).toEqual({ ok: true });
    const [url, init] = fetcher.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://kc.kobotoolbox.org/submission");
    const headers = init.headers as Record<string, string>;
    expect(headers["Authorization"]).toBe("Token secret");
    expect(headers["Content-Type"]).toMatch(/^multipart\/form-data; boundary=/);
    const body = String(init.body);
    expect(body).toContain('name="xml_submission_file"');
    expect(body).toContain(`<aForm id="aForm"><Name>amina_bello</Name><group_a><q1>B</q1></group_a><meta><instanceID>uuid:1</instanceID></meta></aForm>`);
    expect(body).not.toContain("_uuid");
  });

  it("says why when Kobo refuses, asking about the form only when the answer does not tell", async () => {
    const limit = answers(new Response("", { status: 402 }));
    expect(await sendToKobo(config, payload)).toMatchObject({ ok: false, note: expect.stringMatching(/submission limit/) });
    expect(limit).toHaveBeenCalledTimes(1);
    answers(new Response("", { status: 400 }), new Response(JSON.stringify({ deployment_status: "archived" }), { status: 200 }));
    expect(await sendToKobo(config, payload)).toMatchObject({ ok: false, note: expect.stringMatching(/archived/) });
    answers(new Error("offline"));
    expect(await sendToKobo(config, payload)).toMatchObject({ ok: false, note: expect.stringMatching(/could not be reached/) });
    expect(await sendToKobo({ ...config, api_token: null }, payload)).toMatchObject({ ok: false });
    expect(await sendToKobo({ ...config, server_url: "https://10.0.0.4" }, payload)).toMatchObject({ ok: false });
  });

  it("marks an attempt once Kobo has it, never sends one already sent, and leaves out who took it", async () => {
    const row = { id: "row-1", quiz_id: "q", kobo_submission_id: "app:u:pre_test", assessment_type: "pre", score: 1, max_score: 2, percentage: 50, submitted_at: "2026-12-29T09:00:00.000Z", raw: { ...payload, _app_user: "u", _app_attempt: "1", _kobo_sent: false } };
    mocks.update.mockResolvedValue({ error: null });
    const fetcher = answers(new Response("", { status: 201 }));
    expect(await forwardKoboRow(config, row)).toEqual({ kobo: "sent", note: null });
    expect(String((fetcher.mock.calls[0] as [string, RequestInit])[1].body)).not.toContain("_app_user");
    expect(mocks.update).toHaveBeenCalledWith({ raw: { ...row.raw, _kobo_sent: true } }, "row-1");
    expect(await forwardKoboRow(config, { ...row, raw: { ...row.raw, _kobo_sent: true } })).toEqual({ kobo: "sent", note: null });
    expect(fetcher).toHaveBeenCalledTimes(1);
    answers(new Response("", { status: 402 }));
    expect(await forwardKoboRow(config, row)).toMatchObject({ kobo: "waiting", note: expect.stringMatching(/limit/) });
  });
});
