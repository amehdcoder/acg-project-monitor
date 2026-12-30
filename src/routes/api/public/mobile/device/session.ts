import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { DeviceToken } from "@/lib/api-schemas/mobile-device";
import { collectorSession, deviceContext } from "@/lib/api-schemas/mobile-device.server";

export const Route = createFileRoute("/api/public/mobile/device/session")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "getDeviceSession",
        summary: "Short-lived access for a joined phone to its project's Records and Quizzes, as the project's collection account",
        // The device token is the caller's proof; it is checked here each time, so ended access stops being renewed.
        public: true,
        input: z.object({ token: DeviceToken }),
        output: z.object({ accessToken: z.string(), expiresAt: z.iso.datetime() }),
        handler: async ({ input }) => {
          const session = await collectorSession(await deviceContext(input.token));
          return { accessToken: session.accessToken, expiresAt: new Date(session.expiresAt).toISOString() };
        },
      }),
    ),
  },
});
