import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import type { ZentriaClient } from "../zentria/client.js";
import { registerApiTool } from "./_shared.js";

const customerId = z.number().int().positive().describe("Customer id.");

/**
 * Tools for the review system: the customer marks in the portal who they helped, those people get a review request by
 * email and/or SMS, 4 or 5 stars goes on to Google and 1 to 3 stars to a complaint form.
 */
export function registerReviewTools(server: McpServer, client: ZentriaClient): void {
  registerApiTool(server, client, {
    name: "get-review-settings",
    description:
      "Read the review settings of a customer (GET /api/public/customers/{customerId}/review-settings): whether the Reviews tab is on in the portal, email, SMS, the Saturday reminder, and per campaign the Google review link, the sender mailbox, the SMS sender name and what is still missing before requests can go out. Scope: reviews:read.",
    path: "/api/public/customers/{customerId}/review-settings",
    input: { customerId },
  });

  registerApiTool(server, client, {
    name: "update-review-settings",
    description:
      "Change the review settings of a customer (PUT /api/public/customers/{customerId}/review-settings). Fields you leave out keep their value. Scope: reviews:write.",
    method: "PUT",
    path: "/api/public/customers/{customerId}/review-settings",
    input: {
      customerId,
      reviewsEnabled: z.boolean().optional().describe("Shows the Reviews tab in the customer portal."),
      emailEnabled: z.boolean().optional().describe("Send the request by email from the campaign mailbox (needs SMTP settings on the mailbox)."),
      smsEnabled: z.boolean().optional().describe("Send the request by SMS through the team's Twilio number for review SMS."),
      reminderEnabled: z.boolean().optional().describe("One reminder on the Saturday at 10:00 after the request (at least 2 days later), only when the end customer did not open the link."),
      lowScoreGoogleLink: z.boolean().optional().describe("Also show a Google link below the complaint form for 1 to 3 stars."),
      campaigns: z
        .array(
          z.object({
            id: z.number().int().positive().describe("Campaign id of this customer."),
            reviewMailboxId: z
              .number()
              .int()
              .positive()
              .nullable()
              .optional()
              .describe("Default sender mailbox of the campaign. Null: the first mailbox that can send. Requests by mail always go out from the mailbox the mail came in on."),
            reviewSmsSender: z
              .string()
              .max(11)
              .nullable()
              .optional()
              .describe("SMS sender name, at most 11 letters, digits or spaces. Null: the first name of the customer's portal user when it fits, else the Twilio number."),
          }),
        )
        .optional(),
    },
  });

  registerApiTool(server, client, {
    name: "list-review-candidates",
    description:
      "List the approved requests that wait in the Reviews tab of a customer for the answer whether the customer helped them (GET /api/public/customers/{customerId}/review-candidates). Answer one with answer-review-request. Scope: reviews:read.",
    path: "/api/public/customers/{customerId}/review-candidates",
    input: { customerId },
  });

  registerApiTool(server, client, {
    name: "answer-review-request",
    description:
      "Answer for a waiting request, like the customer does in the portal (POST /api/public/customers/{customerId}/review-requests). helped queues the review request to the end customer by email and/or SMS: it goes out at the next fixed moment, Monday to Thursday at 19:15 in the team time zone (sendAfter), with at most one reminder on the Saturday after (10:00, at least 2 days later, only when the link was not opened). Every message has an unsubscribe link; after unsubscribing (unsubscribedAt, status unsubscribed) or opening the link nothing more goes out. still_busy brings the request back after a week. not_helped removes it from the list. Scope: reviews:write.",
    method: "POST",
    path: "/api/public/customers/{customerId}/review-requests",
    input: {
      customerId,
      crmLeadId: z.number().int().positive().describe("Lead id from list-review-candidates."),
      answer: z.enum(["helped", "still_busy", "not_helped"]),
    },
  });

  registerApiTool(server, client, {
    name: "list-review-requests",
    description:
      "List the answered requests of a customer, newest first, with what the end customer did: opened, score, sent on to Google, a complaint or unsubscribed (GET /api/public/customers/{customerId}/review-requests). Scope: reviews:read.",
    path: "/api/public/customers/{customerId}/review-requests",
    input: {
      customerId,
      answer: z.enum(["helped", "still_busy", "not_helped"]).optional(),
      status: z
        .enum(["still_busy", "not_helped", "scheduled", "failed", "sent", "opened", "google", "low_score", "complaint", "unsubscribed"])
        .optional(),
    },
    query: ["answer", "status"],
  });

  registerApiTool(server, client, {
    name: "get-review-request",
    description: "Read one review request with its delivery status per channel and the end customer's reaction (GET /api/public/review-requests/{id}). Scope: reviews:read.",
    path: "/api/public/review-requests/{id}",
    input: { id: z.number().int().positive().describe("Review request id.") },
  });
}
