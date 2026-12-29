import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { ACCESS_ENDED, DeviceToken, DeviceWorkspace } from "@/lib/api-schemas/mobile-device";
import { edge, toWorkspace } from "@/lib/api-schemas/mobile-device.server";

export const Route = createFileRoute("/api/public/mobile/device/workspace")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "getDeviceWorkspace",
        summary: "The project a joined phone works in and every form it may fill in, as the project is set up now",
        // The device token is the caller's proof; it is checked by the same function that issued it.
        public: true,
        input: z.object({ token: DeviceToken }),
        output: DeviceWorkspace,
        handler: async ({ input }) => {
          const reply = await edge("project-enroll", { action: "refresh" }, input.token);
          if (reply.status === 401 || reply.status === 403) throw apiError(403, ACCESS_ENDED);
          if (reply.status !== 200) throw apiError(502, "The project could not be read just now. Try again.");
          const device = reply.body["device"];
          const label = device && typeof device === "object" && typeof (device as { label?: unknown }).label === "string" ? (device as { label: string }).label : "";
          const workspace = toWorkspace(reply.body, label);
          if (!workspace) throw apiError(403, ACCESS_ENDED);
          return workspace;
        },
      }),
    ),
  },
});
