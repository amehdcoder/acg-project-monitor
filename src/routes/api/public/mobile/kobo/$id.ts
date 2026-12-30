import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { countKoboQuestions, KoboForm, koboFeedId, koboFormId, koboRecord, KoboValue, toKoboLists, toKoboRows } from "@/lib/api-schemas/mobile-kobo";
import { checklistFeeds, koboAsset, sendChecklistRecord, wakeChecklistDashboards } from "@/lib/api-schemas/mobile-kobo.server";
import { decodeJpeg } from "@/lib/api-schemas/mobile-photos";
import { forgetPictures } from "@/lib/api-schemas/mobile-pictures.server";

const GONE = "This form is no longer connected on the Integrated Supervisory Checklist page.";

async function feedFor(id: string) {
  const feedId = koboFeedId(id);
  const feed = feedId ? (await checklistFeeds(feedId))[0] : undefined;
  if (!feed) throw apiError(404, GONE);
  return feed;
}

export const Route = createFileRoute("/api/public/mobile/kobo/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getKoboForm",
        summary: "One connected KoboToolbox checklist form with its questions, rules and choice lists, as KoboCollect would download it",
        input: z.object({ id: z.string() }),
        output: KoboForm,
        handler: async ({ input, supabase, userId }) => {
          const account = await requireActiveAccount(supabase, userId);
          if (!account.approved) throw apiError(403, "This account is waiting for an administrator's approval.");
          const feed = await feedFor(input.id);
          const { head, content } = await koboAsset(feed);
          const { rows, unsupported } = toKoboRows(content);
          const settings = content && typeof content === "object" ? (content as { settings?: { instance_name?: unknown } }).settings : undefined;
          const name = head.name ?? feed.name;
          const fillable = head.active && unsupported.length === 0 && rows.length > 0;
          return {
            id: koboFormId(feed.id),
            name,
            detail: feed.name && feed.name !== name && feed.name !== feed.form_uid ? feed.name : null,
            questionCount: countKoboQuestions(rows),
            fillable,
            reason: fillable ? null : !head.active ? "Archived in KoboToolbox" : "This form asks for a kind of answer the mobile app cannot take yet",
            updatedAt: head.updatedAt,
            rows,
            lists: toKoboLists(content),
            instanceName: typeof settings?.instance_name === "string" && settings.instance_name.trim() ? settings.instance_name.trim() : null,
            unsupported,
          };
        },
      }),
      apiPost({
        name: "submitKoboEntry",
        summary: "Put one filled-in checklist into its KoboToolbox form, pictures with it, and tell the Checklist Dashboard; sending the same entry again is safe",
        input: z.object({
          id: z.string(),
          /** Made on the phone when the form is opened: KoboToolbox keeps one record per entry. */
          entryId: z.uuid(),
          values: z.array(KoboValue).max(6000),
          /** The name the form's own rule gives this copy. */
          instanceName: z.string().max(300).nullable().optional(),
        }),
        output: z.object({ ok: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          const account = await requireActiveAccount(supabase, userId);
          if (!account.approved) throw apiError(403, "This account is waiting for an administrator's approval.");
          const feed = await feedFor(input.id);
          const { content } = await koboAsset(feed);
          const { rows, unsupported } = toKoboRows(content);
          if (unsupported.length) throw apiError(409, "This form asks for a kind of answer the mobile app cannot take yet.");
          // Who filled it in and from what is said by the server, never by the phone.
          const metaNames = new Map(rows.filter((row) => row.kind === "meta" && row.name).map((row) => [row.name as string, row.type]));
          const values = input.values.filter((item) => {
            const type = metaNames.get(item.path);
            return type === undefined || type === "start" || type === "end" || type === "today";
          });
          for (const [name, type] of metaNames) {
            if (type === "username") values.push({ path: name, value: account.email ?? account.name });
            else if (type === "deviceid") values.push({ path: name, value: `amehnities:${userId}` });
          }
          const record = koboRecord({ formUid: feed.form_uid, rows, values, instanceId: `uuid:${input.entryId.toLowerCase()}`, instanceName: input.instanceName ?? null });
          if ("problem" in record) throw apiError(400, record.problem);
          const pictures = new Map<string, Uint8Array>();
          const ids = record.files.map((file) => file.photoId);
          if (ids.length) {
            if (ids.length > 20) throw apiError(400, "This entry holds more pictures than one record can carry.");
            const { data, error } = await supabase.from("mobile_form_pictures").select("id, image").eq("user_id", userId).in("id", ids);
            if (error) throw error;
            for (const row of data) {
              const decoded = decodeJpeg(row.image);
              if ("bytes" in decoded) pictures.set(row.id.toLowerCase(), decoded.bytes);
            }
            if (ids.some((id) => !pictures.has(id))) throw apiError(400, "A picture for this entry was not received. Send the entry again.");
          }
          await sendChecklistRecord(feed, record, pictures);
          await wakeChecklistDashboards(feed.form_uid, input.entryId.toLowerCase());
          await forgetPictures(supabase, userId, ids);
          return { ok: true };
        },
      }),
    ),
  },
});
