import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import type { ZentriaClient } from "../zentria/client.js";
import { encodePathSegment, paginationQuery, paginationSchema, registerJsonTool } from "./_shared.js";

/** Read only: calls come from the telephony provider and cannot be written through the API. */
export function registerSalesCallTools(server: McpServer, client: ZentriaClient): void {
  registerJsonTool(
    server,
    "list-sales-calls",
    {
      description:
        "List phone calls on the sales line, newest first, each with its summary; hasTranscript says whether get-sales-call returns a transcript (GET /api/public/sales/calls). Optional dealId or personId filter, or unlinked for calls that are on no deal yet. Scope: sales:read.",
      annotations: { readOnlyHint: true },
      inputSchema: z.object({
        ...paginationSchema,
        dealId: z.number().int().positive().optional().describe("Only calls on this deal."),
        personId: z.number().int().positive().optional().describe("Only calls with this person."),
        unlinked: z.boolean().optional().describe("Only calls that are not linked to a deal."),
      }),
    },
    async (input) => {
      const { dealId, personId, unlinked, ...pagination } = input;

      return client.request({
        path: "/api/public/sales/calls",
        query: {
          ...paginationQuery(pagination),
          ...(dealId !== undefined ? { dealId } : {}),
          ...(personId !== undefined ? { personId } : {}),
          ...(unlinked === true ? { unlinked: 1 } : {}),
        },
      });
    },
  );

  registerJsonTool(
    server,
    "get-sales-call",
    {
      description:
        "Fetch one sales call with its summary and transcript (GET /api/public/sales/calls/{id}). Scope: sales:read.",
      annotations: { readOnlyHint: true },
      inputSchema: z.object({
        id: z.number().int().positive().describe("Sales call id."),
      }),
    },
    async (input) =>
      client.request({ path: `/api/public/sales/calls/${encodePathSegment(input.id)}` }),
  );
}
