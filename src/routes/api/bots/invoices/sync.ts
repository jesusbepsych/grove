import { createFileRoute } from "@tanstack/react-router";
import { handleInvoiceSyncPost } from "@/lib/grove/invoice-handlers.server";

export const Route = createFileRoute("/api/bots/invoices/sync")({
  server: {
    handlers: {
      POST: async ({ request }) => handleInvoiceSyncPost(request),
    },
  },
});
