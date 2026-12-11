import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import type { ZentriaClient } from "../zentria/client.js";
import { encodePathSegment, paginationQuery, paginationSchema, registerJsonTool } from "./_shared.js";

const id = z.number().int().positive().describe("Quote id.");

const UPLOAD_HELP =
  'The answer has a one-time uploadUrl (valid one hour). Upload the PDF with: curl -F "file=@quote.pdf" "<uploadUrl>". If you cannot reach that address, give the link to the user: it opens a page where they pick the PDF.';

export function registerSalesQuoteTools(server: McpServer, client: ZentriaClient): void {
  registerJsonTool(
    server,
    "list-quotes",
    {
      description:
        "List quotes on sales deals (GET /api/public/sales/quotes). Optional dealId and status filter. Scope: sales:read.",
      annotations: { readOnlyHint: true },
      inputSchema: z.object({
        ...paginationSchema,
        dealId: z.number().int().positive().optional().describe("Only quotes on this deal."),
        status: z.enum(["draft", "sent", "signed", "expired"]).optional(),
      }),
    },
    async (input) => {
      const { dealId, status, ...pagination } = input;

      return client.request({
        path: "/api/public/sales/quotes",
        query: {
          ...paginationQuery(pagination),
          ...(dealId !== undefined ? { dealId } : {}),
          ...(status !== undefined ? { status } : {}),
        },
      });
    },
  );

  registerJsonTool(
    server,
    "get-quote",
    {
      description: "Fetch a quote (GET /api/public/sales/quotes/{id}). Scope: sales:read.",
      annotations: { readOnlyHint: true },
      inputSchema: z.object({ id }),
    },
    async (input) => client.request({ path: `/api/public/sales/quotes/${encodePathSegment(input.id)}` }),
  );

  registerJsonTool(
    server,
    "create-quote",
    {
      description: `Create a draft quote on a deal (POST /api/public/sales/deals/{dealId}/quotes). ${UPLOAD_HELP} Sending the quote to the customer is done by a seller in Zentria, not here. Scope: sales:write.`,
      inputSchema: z.object({
        dealId: z.number().int().positive().describe("Deal id."),
        title: z.string().min(1).max(255).describe("Title of the quote, as the customer will see it."),
      }),
    },
    async (input) =>
      client.request({
        method: "POST",
        path: `/api/public/sales/deals/${encodePathSegment(input.dealId)}/quotes`,
        body: { title: input.title },
      }),
  );

  registerJsonTool(
    server,
    "create-quote-upload-link",
    {
      description: `Make a new upload link for the PDF of a draft quote (POST /api/public/sales/quotes/{id}/upload-link). The previous link stops working. ${UPLOAD_HELP} Scope: sales:write.`,
      inputSchema: z.object({ id }),
    },
    async (input) =>
      client.request({
        method: "POST",
        path: `/api/public/sales/quotes/${encodePathSegment(input.id)}/upload-link`,
        body: {},
      }),
  );

  registerJsonTool(
    server,
    "update-quote",
    {
      description: "Change the title of a draft quote (PATCH /api/public/sales/quotes/{id}). Scope: sales:write.",
      inputSchema: z.object({ id, title: z.string().min(1).max(255) }),
    },
    async (input) =>
      client.request({
        method: "PATCH",
        path: `/api/public/sales/quotes/${encodePathSegment(input.id)}`,
        body: { title: input.title },
      }),
  );

  registerJsonTool(
    server,
    "delete-quote",
    {
      description: "Delete a draft quote with its PDF (DELETE /api/public/sales/quotes/{id}). Scope: sales:delete.",
      annotations: { destructiveHint: true },
      inputSchema: z.object({ id }),
    },
    async (input) =>
      client.request({ method: "DELETE", path: `/api/public/sales/quotes/${encodePathSegment(input.id)}` }),
  );
}
