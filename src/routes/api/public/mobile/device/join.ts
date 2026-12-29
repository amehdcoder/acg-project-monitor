import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { DeviceToken, DeviceWorkspace, joinProblem } from "@/lib/api-schemas/mobile-device";
import { edge, toWorkspace } from "@/lib/api-schemas/mobile-device.server";

const caller = (request: Request): string | null => request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;

export const Route = createFileRoute("/api/public/mobile/device/join")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "joinProject",
        summary: "Join one project without an account, with its project code (from the QR code or typed), its PIN when it has one, and a name for this phone",
        // Nobody is signed in: the project code, and the PIN where the project has one, are what let a phone in.
        public: true,
        input: z.object({
          code: z.string().trim().min(4).max(64),
          pin: z.string().trim().max(64).optional(),
          /** Collector or device name; it is saved with every entry this phone sends. */
          label: z.string().trim().min(1).max(120),
          /** Made once by the phone and kept, so joining again replaces its earlier access instead of adding a second device. */
          deviceId: z.uuid(),
        }),
        output: z.object({ token: DeviceToken, workspace: DeviceWorkspace }),
        handler: async ({ input, request }) => {
          const reply = await edge("project-enroll", { action: "enroll", code: input.code, pin: input.pin || undefined, label: input.label, deviceId: input.deviceId.toLowerCase() }, null, caller(request));
          if (reply.status === 429) throw apiError(429, joinProblem("too_many_attempts"));
          if (reply.status >= 500) throw apiError(502, joinProblem(null));
          if (reply.status !== 200) throw apiError(reply.status === 404 ? 404 : 400, joinProblem(reply.body["error"]));
          const workspace = toWorkspace(reply.body, input.label);
          const token = reply.body["token"];
          if (!workspace || typeof token !== "string") throw apiError(502, joinProblem(null));
          return { token, workspace };
        },
      }),
    ),
  },
});
