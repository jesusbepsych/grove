import { createFileRoute } from "@tanstack/react-router";
import { handleInvoiceGet, handleInvoicePatch } from "@/lib/grove/invoice-handlers.server";

export const Route = createFileRoute("/api/invoices/$invoiceId")({
  server: {
    handlers: {
      GET: async ({ request, params }) => handleInvoiceGet(request, params.invoiceId),
      PATCH: async ({ request, params }) => handleInvoicePatch(request, params.invoiceId),
    },
  },
});
