import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import type { ZentriaClient } from "../zentria/client.js";
import { registerApiTool } from "./_shared.js";

const referralId = z.number().int().positive().describe("Referral id.");
const rewardStatus = z.enum(["waiting", "due", "approved", "rejected"]);

/**
 * Tools for referrals: a customer refers a business owner in the portal, that person comes in as a deal in the referral
 * pipeline, and once the deal is won long enough the referring customer gets a discount on the next invoice.
 */
export function registerReferralTools(server: McpServer, client: ZentriaClient): void {
  registerApiTool(server, client, {
    name: "get-referral-settings",
    description:
      "Read the referral settings of the team (GET /api/public/referral-settings): the pipeline referrals come in (null means referrals are off), the reward in cents, the months a won deal must last, what the portal shows for a lost deal, the portal text per open stage and how many customers have referrals on. Scope: referrals:read.",
    path: "/api/public/referral-settings",
    input: {},
  });

  registerApiTool(server, client, {
    name: "update-referral-settings",
    description:
      "Change the referral settings of the team (PUT /api/public/referral-settings). Fields you leave out keep their value. Needs the manage team settings right. Scope: referrals:write.",
    method: "PUT",
    path: "/api/public/referral-settings",
    input: {
      salesPipelineId: z.number().int().positive().nullable().optional().describe("Pipeline id referrals come in (first open stage). Null turns referrals off."),
      rewardCents: z.number().int().min(0).max(1000000).optional().describe("Discount on the next invoice of the referring customer, in cents. 0 is no reward."),
      qualifyingMonths: z.number().int().min(0).max(24).optional().describe("Months after the deal is won before the referral is due for the check."),
      lostDisplay: z.enum(["neutral", "hidden"]).optional().describe("neutral keeps a lost deal in the portal as 'did not become a customer', hidden removes it."),
      stageLabels: z.record(z.string(), z.string().max(60)).optional().describe("Object of stage id to the text the customer sees. An empty text hides the stage. Replaces the current labels."),
    },
  });

  registerApiTool(server, client, {
    name: "list-referrals",
    description:
      "List the referrals of the team, due first, then newest, at most 300 (GET /api/public/referrals). Each has the referring customer, the contact details, the deal with stage and status, alreadyKnown, wonAt, dueOn and the reward status. Scope: referrals:read.",
    path: "/api/public/referrals",
    input: {
      customerId: z.number().int().positive().optional().describe("Only referrals of this referring customer."),
      rewardStatus: rewardStatus.optional().describe("waiting (running), due (to check), approved or rejected."),
    },
  });

  registerApiTool(server, client, {
    name: "get-referral",
    description: "Read one referral (GET /api/public/referrals/{id}). Scope: referrals:read.",
    path: "/api/public/referrals/{id}",
    input: { id: referralId },
  });

  registerApiTool(server, client, {
    name: "create-referral",
    description:
      "Refer a business owner on behalf of a customer, like the customer does in the portal (POST /api/public/customers/{customerId}/referrals). Creates or reuses a person and a deal in the referral pipeline with a pinned note. Needs referrals on for the customer and a referral pipeline. Scope: referrals:write.",
    method: "POST",
    path: "/api/public/customers/{customerId}/referrals",
    input: {
      customerId: z.number().int().positive().describe("The referring customer."),
      name: z.string().max(120).describe("Name of the business owner."),
      company: z.string().max(160).optional(),
      phone: z.string().max(32).optional().describe("Phone or email is required."),
      email: z.string().email().max(190).optional().describe("Phone or email is required."),
      note: z.string().max(2000).optional().describe("Why Rankingpartner fits them."),
    },
  });

  registerApiTool(server, client, {
    name: "link-referral-customer",
    description:
      "Link the customer that came out of a referral (PATCH /api/public/referrals/{id}). Zentria suggests one by email when the referral becomes due. Scope: referrals:write.",
    method: "PATCH",
    path: "/api/public/referrals/{id}",
    input: {
      id: referralId,
      referredCustomerId: z.number().int().positive().nullable().describe("A customer of the team other than the referring one, or null to unlink."),
    },
  });

  registerApiTool(server, client, {
    name: "approve-referral",
    description:
      "Approve the reward of a due referral (POST /api/public/referrals/{id}/approve). The reward of the settings goes as a discount on the next invoice of the referring customer. Scope: referrals:write.",
    method: "POST",
    path: "/api/public/referrals/{id}/approve",
    input: {
      id: referralId,
      referredCustomerId: z.number().int().positive().optional().describe("Link this customer at the same time."),
    },
  });

  registerApiTool(server, client, {
    name: "reject-referral",
    description: "Give no reward for a referral (POST /api/public/referrals/{id}/reject). Scope: referrals:write.",
    method: "POST",
    path: "/api/public/referrals/{id}/reject",
    input: {
      id: referralId,
      reason: z.string().max(1000).optional().describe("Internal reason, never shown to the customer."),
    },
  });
}
