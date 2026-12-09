import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import type { ZentriaClient } from "../zentria/client.js";
import { registerApiTool } from "./_shared.js";

/**
 * "Hoe beslist Zentria": the AI steps with their fixed instructions and rules, the AI answers
 * and rules recorded per lead, and the AI simulator.
 */
export function registerAiDecisionTools(server: McpServer, client: ZentriaClient): void {
  registerApiTool(server, client, {
    name: "list-ai-steps",
    description:
      "List every place where Zentria asks an AI something (GET /api/public/ai/steps), as on the Hoe beslist Zentria screen: what the step does and what data it gets (in Dutch), the fixed rules in code that decide on its answer, and the prompt part that never changes: the exact fixed instruction, answer form (output schema), tools, model, fallback models and a version hash. Team additions such as learning rules are not in the fixed instruction, see list-crm-learning-rules. Needs the AI decisions permission. Scope: ai:read.",
    path: "/api/public/ai/steps",
    input: {
      area: z
        .string()
        .optional()
        .describe("Only steps of this area: crm_leads, mailbox, campaigns, sales, speed_to_lead, business_profiles or mail_templates."),
      key: z.string().optional().describe("Only the step with this key, such as crm.category or crm.authenticity."),
    },
  });

  registerApiTool(server, client, {
    name: "list-crm-lead-ai-decisions",
    description:
      "Explain why a CRM lead got its outcome (GET /api/public/crm/leads/{leadId}/ai-decisions): every AI answer and fixed rule recorded for the lead and its submissions, oldest first, with outcome, reason, model, the instruction version and versionChanged (true when the fixed instruction of the step changed since). Recorded from 9 December 2026; older leads return an empty list. Personal data is left out of the answers. Needs the AI decisions and CRM leads permissions. Scope: ai:read.",
    path: "/api/public/crm/leads/{leadId}/ai-decisions",
    input: {
      leadId: z.number().int().positive().describe("CRM lead id."),
    },
  });

  registerApiTool(server, client, {
    name: "list-ai-simulation-scenarios",
    description:
      "List the scenarios of the AI simulator with the input fields each takes (GET /api/public/ai/simulation-scenarios), including the campaigns and lead value categories of the team to pick from. Scope: ai:read.",
    path: "/api/public/ai/simulation-scenarios",
    input: {},
  });

  registerApiTool(server, client, {
    name: "simulate-ai-prompts",
    description:
      "Show which prompts Zentria would send to the AI for a made-up case (POST /api/public/ai/simulations). Nothing is saved and no AI is called. Scenarios: lead_call (input campaign_id, transcript), lead_mail (campaign_id, from, to, subject, text_body), lead_form (campaign_id, raw_payload object as the website sends it) and single_step (step key from list-ai-steps, message). The lead scenarios also take the answers the AI is assumed to give (assumed_summary, assumed_category, assumed_intent: customer_inquiry, vendor_pitch or unclear) and then work out the fixed rule that approves or rejects the lead. Returns the steps in order, each AI step with its exact message, instruction, answer form and model. Scope: ai:read.",
    method: "POST",
    readOnly: true,
    path: "/api/public/ai/simulations",
    input: {
      scenario: z.enum(["lead_call", "lead_mail", "lead_form", "single_step"]).describe("What to simulate."),
      input: z
        .record(z.string(), z.unknown())
        .describe("The fields of the scenario, see list-ai-simulation-scenarios. Keys are snake_case, such as campaign_id."),
    },
  });
}
