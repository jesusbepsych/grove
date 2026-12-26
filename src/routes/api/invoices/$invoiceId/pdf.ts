import { createFileRoute } from "@tanstack/react-router";
import { handleInvoicePdfGet } from "@/lib/grove/invoice-handlers.server";

export const Route = createFileRoute("/api/invoices/$invoiceId/pdf")({
  server: {
    handlers: {
      GET: async ({ request, params }) => handleInvoicePdfGet(request, params.invoiceId),
    },
  },
});
