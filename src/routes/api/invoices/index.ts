import { createFileRoute } from "@tanstack/react-router";
import { handleDispatchInvoiceGet, handleInvoiceListGet, handleJobProfilesPatch } from "@/lib/grove/invoice-handlers.server";

export const Route = createFileRoute("/api/invoices/")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        if (url.searchParams.has("dispatchId") || url.searchParams.has("routineName")) {
          return handleDispatchInvoiceGet(request);
        }
        return handleInvoiceListGet(request);
      },
      PATCH: async ({ request }) => handleJobProfilesPatch(request),
    },
  },
});
