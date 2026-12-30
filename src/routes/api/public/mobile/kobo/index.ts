import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { koboFormId, KoboFormSummary } from "@/lib/api-schemas/mobile-kobo";
import { checklistFeeds, koboHead } from "@/lib/api-schemas/mobile-kobo.server";

export const Route = createFileRoute("/api/public/mobile/kobo/")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listKoboForms",
        summary: "The KoboToolbox supervisory checklist forms connected on the Integrated Supervisory Checklist page, for approved accounts",
        output: z.object({ forms: z.array(KoboFormSummary) }),
        handler: async ({ supabase, userId }) => {
          const account = await requireActiveAccount(supabase, userId);
          if (!account.approved) throw apiError(403, "This account is waiting for an administrator's approval.");
          const feeds = await checklistFeeds();
          const heads = await Promise.all(feeds.map((feed) => koboHead(feed)));
          return {
            forms: feeds.flatMap((feed, index) => {
              const head = heads[index];
              // A form KoboToolbox would not describe just now is left out; it lists again next time.
              if (!head) return [];
              const name = head.name ?? feed.name;
              return [
                {
                  id: koboFormId(feed.id),
                  name,
                  detail: feed.name && feed.name !== name && feed.name !== feed.form_uid ? feed.name : null,
                  questionCount: head.questionCount,
                  fillable: head.active,
                  reason: head.active ? null : "Archived in KoboToolbox",
                  updatedAt: head.updatedAt,
                },
              ];
            }),
          };
        },
      }),
    ),
  },
});
