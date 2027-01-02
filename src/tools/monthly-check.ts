import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import type { ZentriaClient } from "../zentria/client.js";
import { registerApiTool } from "./_shared.js";

/**
 * The monthly check of Business Profile listings: per listing and month a status (red, orange, green) from a fixed
 * list of checks, one Pipedrive task, a handbook of thresholds the team manages, and exceptions per listing.
 */

const CHECKS = [
  "findability",
  "weak_keywords",
  "posts",
  "reviews_answered",
  "bad_reviews",
  "cleanup",
  "search_terms",
  "profile_integrity",
  "reviews_collected",
  "photos",
  "calls",
  "website_clicks",
] as const;

const checkKey = z.enum(CHECKS);

const period = z
  .string()
  .regex(/^\d{4}-\d{2}$/)
  .describe("The month that was measured, Y-m, for example 2026-12.");

const checks =
  "Checks: our own work (findability in the grid, weak_keywords, posts, reviews_answered, bad_reviews, cleanup, search_terms, profile_integrity), the customer's work (reviews_collected, photos) and the customer figures (calls, website_clicks, only graded when Google delivered every day of the month).";

/** Tools for the monthly check of Business Profile listings. */
export function registerMonthlyCheckTools(server: McpServer, client: ZentriaClient): void {
  registerApiTool(server, client, {
    name: "list-business-profile-monthly-checks",
    description:
      `List the monthly checks of the team, newest month first, red before orange before green (GET /api/public/business-profiles/monthly-checks). From the 7th to the 15th of the next month Zentria checks every listing. ${checks} status is the worst of our own checks, or the status set by hand (override, with computedStatus next to it). Each result has status green, orange, red, unavailable (no data), excepted (exception for this listing) or off (switched off in the handbook, or the listing has no active customer: then only cleanup runs), a summary line and the measured values. final is true once the Google figures were complete or the 15th passed. task is the one Pipedrive task of the listing for the month: simulated while tasks are off in the handbook, pending, sent, done, suppressed (no Pipedrive) or failed. Use it for "which listings are red this month?" or "where are posts behind?". Scope: business-profiles:read.`,
    path: "/api/public/business-profiles/monthly-checks",
    input: {
      period: period.optional(),
      status: z.enum(["red", "orange", "green"]).optional().describe("Only listings with this status."),
      check: checkKey.optional().describe("Only listings where this check is red or orange."),
      locationId: z.number().int().positive().optional().describe("Only this location."),
      customerId: z.number().int().positive().optional().describe("Only locations of this customer."),
      campaignId: z.number().int().positive().optional().describe("Only locations of this campaign."),
      page: z.number().int().min(1).optional().describe("Page number (default 1)."),
      itemsPerPage: z.number().int().min(1).max(100).optional().describe("Items per page (default 25, max 100)."),
    },
  });

  registerApiTool(server, client, {
    name: "get-business-profile-monthly-check",
    description:
      "One monthly check with every result, the missing and low-view days of the Google figures, the signals of calls and website clicks (drop, rise, seasonal, confirmed) and the task (GET /api/public/business-profiles/monthly-checks/{id}). Scope: business-profiles:read.",
    path: "/api/public/business-profiles/monthly-checks/{id}",
    input: { id: z.number().int().positive().describe("Monthly check id from list-business-profile-monthly-checks.") },
  });

  registerApiTool(server, client, {
    name: "get-business-profile-monthly-check-summary",
    description:
      "Totals of the monthly check for one month (GET /api/public/business-profiles/monthly-checks/summary): listings per status, per check the count per status, the tasks per status and periods (the months that have checks). learning looks back over the last 3 final months: per check the share of graded listings that were red or orange (firingPct), how often data was missing (unavailable), exceptions, tasks and tasks done, plus the statuses set by hand. Use it to see how the team is doing and to propose a better handbook: a check that fires for most listings is probably too strict. Scope: business-profiles:read.",
    path: "/api/public/business-profiles/monthly-checks/summary",
    input: { period: period.optional().describe("The month (Y-m); default the latest month with checks.") },
  });

  registerApiTool(server, client, {
    name: "override-business-profile-monthly-check",
    description:
      "Set the status of a listing for the month by hand, with a reason, for example green because the customer stopped posting on purpose (PUT /api/public/business-profiles/monthly-checks/{id}/override). status null removes the override. Green before the task of the month is made means no task; a task already in Pipedrive does not change. Confirm with the user first. Answers the check. Scope: business-profiles-admin:write.",
    method: "PUT",
    path: "/api/public/business-profiles/monthly-checks/{id}/override",
    input: {
      id: z.number().int().positive().describe("Monthly check id."),
      status: z.enum(["red", "orange", "green"]).nullable().describe("The status to set, or null to remove the override."),
      reason: z.string().min(1).max(2000).describe("Why, shown next to the status in Zentria."),
    },
    readOnly: false,
  });

  registerApiTool(server, client, {
    name: "get-business-profile-check-handbook",
    description:
      "The handbook of the monthly check of the team (GET /api/public/business-profiles/check-handbook): settings (per check <check>_enabled and the thresholds, such as posts_orange_days and posts_red_days since the last post, findability_orange_drop and findability_red_drop in grid score points against the 4 weeks before, bad_reviews_count within bad_reviews_days, calls_drop_pct, tasks_max_per_run and task_due_days_red in workdays), notes (the written handbook), tasksEnabled (Pipedrive tasks on; only switched in Zentria), numbers with default, min and max per key, the open proposals and the last 20 revisions. Scope: business-profiles:read.",
    path: "/api/public/business-profiles/check-handbook",
    input: {},
  });

  registerApiTool(server, client, {
    name: "propose-business-profile-check-handbook-change",
    description:
      "Propose a change of the handbook of the monthly check (POST /api/public/business-profiles/check-handbook/proposals). It changes nothing until someone approves it in Zentria. changes holds only known keys of get-business-profile-check-handbook within their min and max, for example {\"posts_red_days\": 21, \"photos_enabled\": false}; tasksEnabled cannot be proposed. An open proposal on the same keys is replaced. Answers proposal and preview: the listings per status in the latest month now (before) and with the change (after), and the listings whose status changes. Use learning of get-business-profile-monthly-check-summary to back the proposal. Refused (422) on unknown keys, numbers out of bounds or a proposal that changes nothing. Scope: business-profiles-admin:write.",
    method: "POST",
    path: "/api/public/business-profiles/check-handbook/proposals",
    input: {
      changes: z
        .record(z.string(), z.union([z.number().int(), z.boolean()]))
        .optional()
        .describe("Settings to change: <check>_enabled booleans and whole numbers for the thresholds."),
      notes: z.string().max(20000).optional().describe("New text of the written handbook."),
      reason: z.string().min(1).max(2000).describe("Why this change, shown to whoever approves it."),
    },
    readOnly: false,
  });

  registerApiTool(server, client, {
    name: "list-business-profile-check-exceptions",
    description:
      "List the exceptions of the monthly check: a check switched off for one listing, with the reason, until when (endsOn, null = no end) and who made it (GET /api/public/business-profiles/check-exceptions). Withdrawn ones stay with withdrawnAt. Scope: business-profiles:read.",
    path: "/api/public/business-profiles/check-exceptions",
    input: {
      locationId: z.number().int().positive().optional().describe("Only this location."),
      active: z.boolean().optional().describe("true: only exceptions that count today."),
      page: z.number().int().min(1).optional().describe("Page number (default 1)."),
      itemsPerPage: z.number().int().min(1).max(100).optional().describe("Items per page (default 25, max 100)."),
    },
  });

  registerApiTool(server, client, {
    name: "create-business-profile-check-exception",
    description:
      "Switch one check off for one listing, for example no alarm on bad reviews for a customer who asked for that (POST /api/public/business-profiles/check-exceptions). The check then counts as excepted in the monthly check from the next run. Confirm with the user first. Scope: business-profiles-admin:write.",
    method: "POST",
    path: "/api/public/business-profiles/check-exceptions",
    input: {
      locationId: z.number().int().positive().describe("Location id."),
      check: checkKey.describe("The check to switch off."),
      reason: z.string().min(1).max(2000).describe("Why, shown in Zentria."),
      endsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Last day the exception counts, YYYY-MM-DD. Leave out for no end."),
    },
    readOnly: false,
  });

  registerApiTool(server, client, {
    name: "withdraw-business-profile-check-exception",
    description:
      "Withdraw an exception of the monthly check (DELETE /api/public/business-profiles/check-exceptions/{id}): the check counts again from the next run. The exception stays in the history with withdrawnAt. Scope: business-profiles-admin:write.",
    method: "DELETE",
    path: "/api/public/business-profiles/check-exceptions/{id}",
    input: { id: z.number().int().positive().describe("Exception id from list-business-profile-check-exceptions.") },
    readOnly: false,
  });
}
