import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import type { ZentriaClient } from "../zentria/client.js";
import { paginationSchema, registerApiTool } from "./_shared.js";

/**
 * "How is customer X doing?": the status of a customer or campaign in one call, the Google numbers of a campaign,
 * grid rank tracking of Business Profile listings, services sent to Google and the origin report of sales deals.
 */

const page = { page: paginationSchema.page, itemsPerPage: paginationSchema.itemsPerPage };

const period = {
  period: z
    .enum(["last_7", "last_28", "last_90", "this_month", "last_month", "custom"])
    .optional()
    .describe("Period of the Google and review numbers (default last_28). Compared with the period of the same length before it."),
  from: z.string().optional().describe("Start date YYYY-MM-DD, for period=custom."),
  to: z.string().optional().describe("End date YYYY-MM-DD, for period=custom."),
};

const sections =
  "Every section is {available: true, data} or {available: false, reason} with reason missing_scope, no_permission or module_off, so a token with only some scopes still gets the rest: leads needs dashboard:read, Google, grid and reviews need business-profiles:read, invoices needs invoices:read. Money is in whole euro cents.";

/** Tools for customer and campaign status, Google data, grid rank tracking and the sales origin report. */
export function registerStatusTools(server: McpServer, client: ZentriaClient): void {
  registerApiTool(server, client, {
    name: "get-campaign-status",
    description:
      `Start here for questions like "how is Dakdekker Specialist X doing?" about one campaign (GET /api/public/campaigns/{id}/status). One call returns: leads this calendar month (goal attainment against the prorated target, attainmentStatus, lead value, leads still needed per category, the 5 latest leads), Search Console (clicks, impressions, ctr, position) and GA4 (sessions, usersPerDay, keyEvents) of the campaign against the previous period (data null when not linked), Business Profile results of the linked listings (views, calls, websiteClicks, directionRequests), the latest grid score per listing and keyword with the previous score and trend, reviews (count and rating in the period, without reply) and the open invoices of the customer. Find the campaign id with list-campaigns (filter customerId or q). ${sections} Scope: campaigns:read, dashboard:read, business-profiles:read, invoices:read.`,
    path: "/api/public/campaigns/{id}/status",
    input: { id: z.number().int().positive().describe("Campaign id from list-campaigns."), ...period },
  });

  registerApiTool(server, client, {
    name: "get-customer-status",
    description:
      `Status of a customer over all its campaigns in one call (GET /api/public/customers/{id}/status): leads this calendar month over all campaigns with goal attainment and the latest leads, per active campaign its Search Console and GA4 numbers, Business Profile results of all linked listings, the latest grid scores with trend, reviews and open invoices. Use get-campaign-status when the question is about one campaign or location. Find the customer id with list-customers (q = name). ${sections} Scope: customers:read, dashboard:read, business-profiles:read, invoices:read.`,
    path: "/api/public/customers/{id}/status",
    input: { id: z.number().int().positive().describe("Customer id from list-customers."), ...period },
  });

  registerApiTool(server, client, {
    name: "get-campaign-google-data",
    description:
      "Google numbers of a campaign for a period against the period before (GET /api/public/campaigns/{id}/google-data): searchConsole (clicks, impressions, ctr in %, position weighted by impressions), analytics (GA4 sessions, usersPerDay, keyEvents = conversions) and businessProfiles (totals and per linked listing: views, calls, websiteClicks, directionRequests). Each metric has value, previous, delta and deltaPct. searchConsole or analytics is null when the campaign has no link; link.error scope_missing, no_access, needs_reauth or account_missing means Zentria cannot read it (reconnect the Google account in Zentria). Google reports 2 to 3 days late. Scope: business-profiles:read.",
    path: "/api/public/campaigns/{id}/google-data",
    input: { id: z.number().int().positive().describe("Campaign id."), ...period },
  });

  registerApiTool(server, client, {
    name: "get-campaign-search-console",
    description:
      "Search Console history of the website of a campaign per page, keyword, keyword per page or day (GET /api/public/campaigns/{id}/search-console). Use it for questions like \"which pages get clicks\" or \"which keywords bring people to /contact/\". Each row has clicks, impressions, ctr in % and position (weighted by impressions, lower is better). total is what Google counts for the selection, listed adds up all rows, notListed is the difference: rare keywords Google hides for privacy and rows it leaves out, so never present the listed keywords as complete. With query set, total and notListed are null: Google has no total for a part of the keywords. status: not_linked (link a site first), waiting or fetching (older history is still coming in, complete from dataFrom on) or ready. Presets end on dataUntil, the last final day, 2 to 3 days ago. The numbers are for the whole site; siteCampaignIds are the campaigns that share it. Google never tells which keyword one lead used. 404 when the seo-results module is off for the team. Scope: business-profiles:read.",
    path: "/api/public/campaigns/{id}/search-console",
    input: {
      id: z.number().int().positive().describe("Campaign id from list-campaigns."),
      by: z.enum(["page", "query", "page_query", "day"]).optional().describe("What one row is (default page). query = keyword, page_query = keyword per page."),
      page: z.string().min(1).optional().describe("Only this page: a path like /contact/ or a full address."),
      query: z.string().min(1).optional().describe("Only keywords that contain this text."),
      period: period.period.describe("Default last_28."),
      from: period.from,
      to: period.to,
      sort: z.enum(["clicks", "impressions", "position"]).optional().describe("Default clicks. Days are always in order."),
      limit: z.number().int().min(1).max(1000).optional().describe("Rows per answer (default 100). rowCount is the number of rows in all."),
      offset: z.number().int().min(0).optional().describe("Rows to skip."),
    },
  });

  registerApiTool(server, client, {
    name: "get-campaign-seo-results",
    description:
      "SEO results of the website of a campaign: per page the clicks, impressions and position from Google next to the leads that came through a form on that page (GET /api/public/campaigns/{id}/seo-results). Use it for questions like \"which pages bring in leads\" or \"which pages get clicks but no leads\" (withoutLeads). leads, approved, toReview and valueCents leave out leads that came through an ad, those are in adLeads. approved is the status of today without disputed leads, toReview still has to be judged. valueCents is null without crm:read. unlinked are leads that belong to no page of the site: noPage, calls and otherSite. Never calculate a conversion rate: visitors from other sources use the same forms. Clicks are for the whole site, leads for leadCampaignIds. Presets end on dataUntil, the last final Google day, 2 to 3 days ago. previous is null when the period before is not completely stored; trend has blocks of seven days. status: not_linked, waiting, period_not_ready, fetching (complete from dataFrom on) or ready. For keywords of a page use get-campaign-search-console. 404 when the seo-results module is off for the team. Scope: business-profiles:read.",
    path: "/api/public/campaigns/{id}/seo-results",
    input: {
      id: z.number().int().positive().describe("Campaign id from list-campaigns."),
      page: z.string().min(1).optional().describe("Only this page: a path like /contact/ or a full address. total, previous and trend are then for that page."),
      search: z.string().min(1).optional().describe("Only pages with this text in the address."),
      withoutLeads: z.boolean().optional().describe("true for only pages with clicks and no leads."),
      onlyCampaign: z.boolean().optional().describe("true to count only leads of this campaign. By default the leads of all campaigns on the site count."),
      category: z.string().min(1).optional().describe("Only leads with this lead value category key, or unclassified or other. Needs crm:read."),
      period: period.period.describe("Default last_28."),
      from: period.from,
      to: period.to,
      sort: z.enum(["clicks", "impressions", "position", "leads", "approved", "value", "page"]).optional().describe("Default clicks. value needs crm:read."),
      dir: z.enum(["asc", "desc"]).optional().describe("Default desc."),
      limit: z.number().int().min(1).max(1000).optional().describe("Rows per answer (default 100). rowCount is the number of rows in all."),
      offset: z.number().int().min(0).optional().describe("Rows to skip."),
    },
  });

  registerApiTool(server, client, {
    name: "get-business-profile-grid",
    description:
      "Grid rank tracking of a Business Profile location (GET /api/public/business-profiles/locations/{locationId}/grid): the grid (size, radius, keywords, frequency, source of its scheduled runs, scheduledMode, next run; null when not set up), estimateScheduledUsd (what one scheduled run costs; scheduled runs always use the cheaper standard queue), the cost estimate of one run started by hand (estimates[source][depth][live|standard] for every choice), the DataForSEO budget of the team (connected, monthly budget, spent this month; spentThisMonthUsd is the whole team, all locations and grid checks together, not this location), the latest finished run per keyword and source with gridScore (0-100), avgRank, top3Pct, top10Pct, foundPct, the score of the run before and the trend, and the latest 20 runs. Every run has a source: search (Google Search on mobile, 15 deep by default; top 3 = the local block above the regular results) or maps (Google Maps, 100 deep; all runs from before the source choice). Scores of the two sources do not compare, so never mix them in one trend. Grid score per point: position 1-3 = 100, 4-10 = 50, 11-20 = 20, lower or not found = 0. Scope: business-profiles:read.",
    path: "/api/public/business-profiles/locations/{locationId}/grid",
    input: { locationId: z.number().int().positive().describe("Location id from list-business-profile-locations.") },
  });

  registerApiTool(server, client, {
    name: "list-business-profile-grid-runs",
    description:
      "List grid measurements of the team, newest first, without points (GET /api/public/business-profiles/grid-runs). Each run is one keyword on one location with source (search or maps), depth, status (queued, running, done, partial, failed), gridScore, avgRank, top3Pct, top10Pct, foundPct, costUsd and times, and previous: the run before it of the same keyword and source to compare with (null when there is none or the grid settings changed since, so the comparison starts over; runs only compare with the same source and depth). Filter on location, campaign, customer, keyword, source or status. Scope: business-profiles:read.",
    path: "/api/public/business-profiles/grid-runs",
    input: {
      locationId: z.number().int().positive().optional(),
      campaignId: z.number().int().positive().optional().describe("Only runs of locations linked to this campaign."),
      customerId: z.number().int().positive().optional().describe("Only runs of locations linked to this customer."),
      keyword: z.string().min(1).optional().describe("Exact keyword, case insensitive."),
      source: z.enum(["search", "maps"]).optional().describe("search (Google Search) or maps (Google Maps)."),
      status: z.enum(["queued", "running", "done", "partial", "failed"]).optional(),
      ...page,
    },
  });

  registerApiTool(server, client, {
    name: "get-business-profile-grid-run",
    description:
      "One grid measurement with every point (GET /api/public/business-profiles/grid-runs/{id}): row, col, lat, lng, rank (null = not in the results: the depth of the run (15 by default) for source search, top 100 for maps; rank 1-3 on search is the local block), previousRank at the same point in the previous run of the same source (null after a change of the grid settings: size, radius, centre, zoom or device; only the same source and depth compare), and the top 3 results there (competitors). Also the previous run's summary. Use it to say where on the map the listing ranks well or badly. Scope: business-profiles:read.",
    path: "/api/public/business-profiles/grid-runs/{id}",
    input: { id: z.number().int().positive().describe("Grid run id.") },
  });

  registerApiTool(server, client, {
    name: "start-business-profile-grid-run",
    description:
      "Start a grid measurement of a location now, one run per keyword of its grid (POST /api/public/business-profiles/locations/{locationId}/grid/run). Costs money: every point is a paid DataForSEO search within the team's monthly budget. source search (default, Google Search on mobile, top 15) costs twice as much as maps (Google Maps, top 100), because DataForSEO bills Search per 10 places rounded up; search with depth 10 costs the same as maps. The prices below are for maps or search depth 10. mode standard (default, \"Goedkoop\") goes through the DataForSEO queue at about $0.0006 per point (7x7 with 3 keywords is about $0.09) and takes a few minutes; mode live (\"Snel\") is done in about 20 seconds at about $0.002 per point (about $0.29). A run started by hand does not move the next scheduled run, unless that slot is already due or the grid never measured. estimates of get-business-profile-grid give the exact cost of every choice. Confirm the cost, source and mode with the user first. Refused (422) when the location has no grid, the team has no DataForSEO login, a run is still open or the budget would be exceeded. Poll get-business-profile-grid-run for the result. Scope: business-profiles-admin:write.",
    method: "POST",
    path: "/api/public/business-profiles/locations/{locationId}/grid/run",
    input: {
      locationId: z.number().int().positive().describe("Location id with a grid (see get-business-profile-grid)."),
      mode: z
        .enum(["live", "standard"])
        .optional()
        .describe("standard (default): about a third of the price, a few minutes. live: fast, about 20 seconds."),
      source: z
        .enum(["search", "maps"])
        .optional()
        .describe("search (default): Google Search on mobile, where most people search; top 3 is the local block. maps: Google Maps, up to position 100, like runs from before the source choice."),
      depth: z
        .union([z.literal(15), z.literal(10), z.literal(20)])
        .optional()
        .describe("Search only: 15 (default), 10 (half the price) or 20 (same price as 15)."),
    },
    readOnly: false,
  });

  registerApiTool(server, client, {
    name: "set-business-profile-grid",
    description:
      "Set the grid of a Business Profile location, the same as saving the Grid tab in Zentria (PUT /api/public/business-profiles/locations/{locationId}/grid). Use it to put the keywords to track (1 to 5) on a listing, for example when moving keywords over from Localo or BriefcaseGMB. Only the sent fields change; keywords replaces the whole list. A location without a grid starts from size 7 (7x7), radiusKm 5, zoom 13, mobile, Google Search, frequency weekly and enabled, centred on the listing (send centerLat and centerLng when the listing has no coordinates). Monthly grids measure on the 1st of every month at 06:00 Amsterdam time. Saving measures nothing, but a new or newly scheduled grid gets its first run within about 15 minutes and every run costs DataForSEO credit. Scheduled runs always use the cheaper DataForSEO standard queue (grid.scheduledMode is \"standard\"); there is no live or fast choice for scheduled runs, so nothing to set for that. estimateScheduledUsd in the answer is what one scheduled run costs (7x7, one keyword, Google Search: about $0.059); estimateUsd (live, about $0.196) and estimateStandardUsd are the prices of a run started by hand with start-business-profile-grid-run, not of the schedule. Confirm with the user before switching on many grids. Answers locationId, grid, estimateScheduledUsd, estimateUsd and estimateStandardUsd. Refused (422) when the location has no Google place id, no centre or no keywords. Refused (422) when a scheduled grid is switched on for a location that is not linked to an active customer. Scope: business-profiles-admin:write.",
    method: "PUT",
    path: "/api/public/business-profiles/locations/{locationId}/grid",
    input: {
      locationId: z.number().int().positive().describe("Location id from list-business-profile-locations."),
      keywords: z.array(z.string().min(1).max(120)).min(1).max(5).optional().describe("The keywords to track, 1 to 5. Replaces the current list. Required for a location without a grid."),
      size: z.union([z.literal(3), z.literal(5), z.literal(7), z.literal(9)]).optional().describe("Points per side: 3, 5, 7 (default) or 9."),
      radiusKm: z.number().min(0.5).max(25).optional().describe("Distance of the outer points from the centre in km (default 5)."),
      zoom: z.number().int().min(10).max(17).optional().describe("Map zoom per search (default 13). Keep it the same over time."),
      centerLat: z.number().min(-90).max(90).optional().describe("Centre latitude; default the listing itself."),
      centerLng: z.number().min(-180).max(180).optional().describe("Centre longitude; default the listing itself."),
      device: z.enum(["mobile", "desktop"]).optional().describe("Google Maps device (default mobile); Search always measures mobile."),
      source: z.enum(["search", "maps"]).optional().describe("Source of the scheduled runs: search (default for a new grid) or maps."),
      frequency: z.enum(["weekly", "biweekly", "monthly", "manual"]).optional().describe("How often to measure (default weekly for a new grid; monthly measures on the 1st)."),
      enabled: z.boolean().optional().describe("Measure on schedule (default true)."),
    },
    readOnly: false,
  });

  registerApiTool(server, client, {
    name: "list-business-profile-service-pushes",
    description:
      "Services of a location that were sent to Google from Zentria, newest first (GET /api/public/business-profiles/locations/{locationId}/service-pushes): mode (add or replace), status (queued, pending = Google is reviewing, published, differs = Google shows another list, failed, superseded), how many were added and removed, which ones Google left out, who sent it and when it was checked. Empty when sending services is not switched on for the team. The service list itself is standardProfile.services of get-business-profile-location. Sending is only possible in Zentria. Scope: business-profiles:read.",
    path: "/api/public/business-profiles/locations/{locationId}/service-pushes",
    input: { locationId: z.number().int().positive().describe("Location id.") },
  });

  registerApiTool(server, client, {
    name: "get-sales-attribution-report",
    description:
      "Origin report of sales deals (GET /api/public/sales/attribution-report), like Sales > Herkomst in Zentria: per platform (meta, google, direct, ...) and ad campaign, ad set or ad, the number of leads and how many reached booked, no_show, offer, won and lost, plus wonValue and the deal ids, and totals. Based on the ad parameters of the landing page when the form was sent. Default the last 90 days. The origin of one deal is in get-deal (origin). Scope: sales:read.",
    path: "/api/public/sales/attribution-report",
    input: {
      from: z.string().optional().describe("First day the deal was created, YYYY-MM-DD."),
      to: z.string().optional().describe("Last day, YYYY-MM-DD."),
      level: z.enum(["campaign", "adset", "ad"]).optional().describe("Group by ad campaign (default), ad set or ad."),
      pipelineId: z.number().int().positive().optional(),
      formId: z.number().int().positive().optional(),
      platform: z.string().max(32).optional().describe("Only this platform, for example meta or google."),
    },
  });
}
