import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/mpesa/payout/callback")({
  server: {
    handlers: {
      POST: async () => Response.json({ error: "This payment method is no longer supported." }, { status: 410 }),
    },
  },
});
