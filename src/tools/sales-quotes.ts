import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import type { ZentriaClient } from "../zentria/client.js";
import { encodePathSegment, paginationQuery, paginationSchema, registerJsonTool } from "./_shared.js";

const id = z.number().int().positive().describe("Quote id.");

const STATUS_HELP =
  "Status: draft (can change), sent (the seller signed and sent it; the customer can sign on signUrl until validUntil), signed or expired. viewedAt, signedAt, signerName and events show what the customer did.";

const DETAILS = {
  reference: z.string().max(64).nullable().optional().describe("Reference on the mail, for example AE-VBS-2026-01."),
  intro: z.string().max(1000).nullable().optional().describe("Short intro in the mail. Empty uses the standard text."),
  highlights: z
    .array(z.string().max(160))
    .max(6)
    .optional()
    .describe("Bullets in the mail and next to the signing block, for example 'No setup costs'."),
  recipientName: z.string().max(255).nullable().optional().describe("Customer who signs. Defaults to the deal contact in Zentria."),
  recipientEmail: z.string().email().max(255).nullable().optional().describe("E-mail address the quote mail goes to."),
  recipientRole: z.string().max(120).nullable().optional().describe("Role of the customer, for example Owner."),
  validUntil: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional()
    .describe("Last day the customer can sign (Y-m-d). Empty uses the team default (30 days unless set)."),
  reminderDays: z
    .array(z.number().int().min(1).max(90))
    .max(5)
    .nullable()
    .optional()
    .describe("Days after sending on which the customer gets a reminder while not signed, for example [3, 7]. [] for none, null for the team default."),
};

const UPLOAD_HELP =
  'The answer has a one-time uploadUrl (valid one hour). Upload the PDF with: curl -F "file=@quote.pdf" "<uploadUrl>". If you cannot reach that address, give the link to the user: it opens a page where they pick the PDF.';

export function registerSalesQuoteTools(server: McpServer, client: ZentriaClient): void {
  registerJsonTool(
    server,
    "list-quotes",
    {
      description:
        `List quotes on sales deals (GET /api/public/sales/quotes). Optional dealId and status filter. ${STATUS_HELP} Scope: sales:read.`,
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
      description: `Fetch a quote (GET /api/public/sales/quotes/{id}). ${STATUS_HELP} Scope: sales:read.`,
      annotations: { readOnlyHint: true },
      inputSchema: z.object({ id }),
    },
    async (input) => client.request({ path: `/api/public/sales/quotes/${encodePathSegment(input.id)}` }),
  );

  registerJsonTool(
    server,
    "create-quote",
    {
      description: `Create a draft quote on a deal (POST /api/public/sales/deals/{dealId}/quotes). ${UPLOAD_HELP} Then fill in the details for the customer with update-quote. Sending is done by the seller in Zentria, because the seller signs by sending; tell the user the quote is ready on the deal. Scope: sales:write.`,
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
      description:
        "Change a draft quote (PATCH /api/public/sales/quotes/{id}): the title and what the customer sees in the mail and on the signing page. Only the fields you pass change. The seller then signs and sends it in Zentria. Scope: sales:write.",
      inputSchema: z.object({ id, title: z.string().min(1).max(255).optional(), ...DETAILS }),
    },
    async (input) => {
      const { id: quoteId, ...body } = input;

      return client.request({
        method: "PATCH",
        path: `/api/public/sales/quotes/${encodePathSegment(quoteId)}`,
        body: Object.fromEntries(Object.entries(body).filter(([, value]) => value !== undefined)),
      });
    },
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
