import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import type { ZentriaClient } from "../zentria/client.js";
import { paginationSchema, registerApiTool } from "./_shared.js";

const campaignId = z.number().int().positive().describe("Campaign id from list-campaigns.");
const connectionId = (what: string) => z.number().int().positive().describe(`${what} id.`);

const page = { page: paginationSchema.page, itemsPerPage: paginationSchema.itemsPerPage };

const mapping = z
  .array(
    z.object({
      path: z.string().min(1).max(255).describe("Path of the field in the Elementor payload, for example fields.email.value."),
      name: z.string().min(1).max(255).describe("Name of the variable."),
      leadField: z.enum(["name", "email", "phone", "description"]).nullable().optional().describe("Lead field this value fills."),
    }),
  )
  .describe("Which payload fields become which lead fields. Replaces the whole mapping.");

const mailboxFields = {
  name: z.string().min(1).max(255),
  imapHost: z.string().min(1).max(255).describe("Mail server host, not an email address, for example imap.example.com."),
  imapPort: z.number().int().min(1).max(65535),
  imapEncryption: z.enum(["ssl", "tls", "none"]),
  username: z.string().min(1).max(255),
  folder: z.string().min(1).max(255).describe("IMAP folder to poll, for example INBOX."),
  lookbackDays: z.number().int().min(1).max(365).describe("How many days back new mail is looked at."),
  markAsRead: z.boolean().optional(),
  everyMailIsLead: z
    .boolean()
    .optional()
    .describe("Every mail counts as a real request without the AI check. Only for a mailbox that receives nothing else. Default false."),
  moveSpam: z
    .boolean()
    .optional()
    .describe('Move obvious advertising and acquisition to the folder "Zentria spam" in the customer\'s mailbox. The lead check runs either way. Default false.'),
  movePlatformMail: z
    .boolean()
    .optional()
    .describe('With moveSpam, also move platform mail, autoreplies and notifications to "Zentria platforms en automatisch". Default false.'),
  spamFilterContext: z
    .string()
    .max(1000)
    .nullable()
    .optional()
    .describe("What this customer does and which mail is not spam for them, for the spam filter (for example a therapist whose professional newsletters are not spam). Empty or null means the filter assumes a small trade business."),
  isLive: z.boolean().optional().describe("Whether the mailbox is polled. Default true for a new mailbox."),
  smtpHost: z
    .string()
    .max(255)
    .nullable()
    .optional()
    .describe("SMTP server to send review requests from this mailbox, for example smtp.example.com. Empty: the IMAP server is used (port 465, SSL unless smtpPort or smtpEncryption say otherwise)."),
  smtpPort: z.number().int().min(1).max(65535).nullable().optional().describe("SMTP port. Default 465."),
  smtpEncryption: z.enum(["ssl", "tls", "none"]).nullable().optional().describe("ssl (465), tls for STARTTLS (587) or none. Default ssl."),
  smtpUsername: z.string().max(255).nullable().optional().describe("SMTP username. Empty: the IMAP username."),
  smtpPassword: z.string().max(255).nullable().optional().describe("SMTP password, write-only. Empty keeps the stored one; with none stored the IMAP password is used."),
};

const secretNote = "The password is write-only and never returned.";

/** Tools for Elementor, mailbox and Voys connections of a campaign. */
export function registerConnectionTools(server: McpServer, client: ZentriaClient): void {
  // Elementor
  registerApiTool(server, client, {
    name: "list-elementor-connections",
    description:
      "List the Elementor form connections of a campaign (GET /api/public/campaigns/{campaignId}/elementor-connections). The webhook URL carries the ingest token and is only shown to users who can see customers. Scope: connections:read.",
    path: "/api/public/campaigns/{campaignId}/elementor-connections",
    input: { campaignId, ...page },
  });

  registerApiTool(server, client, {
    name: "get-elementor-connection",
    description:
      "Get an Elementor connection with its mapping, test mode, webhook URL and last test payload (GET /api/public/elementor-connections/{id}). Scope: connections:read.",
    path: "/api/public/elementor-connections/{id}",
    input: { id: connectionId("Elementor connection") },
  });

  registerApiTool(server, client, {
    name: "create-elementor-connection",
    description:
      "Create an Elementor connection for a campaign (POST /api/public/campaigns/{campaignId}/elementor-connections). It starts in test mode for 10 minutes and not live: post the Elementor form to the returned webhookUrl, read lastTestPayload, then set the mapping with update-elementor-connection. Scope: connections:write.",
    method: "POST",
    path: "/api/public/campaigns/{campaignId}/elementor-connections",
    input: { campaignId, name: z.string().min(1).max(255), mapping: mapping.optional() },
  });

  registerApiTool(server, client, {
    name: "update-elementor-connection",
    description:
      "Update an Elementor connection: name, isLive and mapping (PUT /api/public/elementor-connections/{id}). Fields you leave out stay as they are. Scope: connections:write.",
    method: "PUT",
    path: "/api/public/elementor-connections/{id}",
    input: {
      id: connectionId("Elementor connection"),
      name: z.string().min(1).max(255).optional(),
      isLive: z.boolean().optional().describe("Whether submissions become leads."),
      mapping: mapping.optional(),
    },
  });

  registerApiTool(server, client, {
    name: "delete-elementor-connection",
    description: "Delete an Elementor connection (DELETE /api/public/elementor-connections/{id}). Scope: connections:write.",
    method: "DELETE",
    path: "/api/public/elementor-connections/{id}",
    input: { id: connectionId("Elementor connection") },
    destructive: true,
  });

  registerApiTool(server, client, {
    name: "enable-elementor-test-mode",
    description:
      "Switch test mode on for 10 minutes and clear the last test payload, so the next form submission is captured for the mapping instead of becoming a lead (POST /api/public/elementor-connections/{id}/test-mode). Scope: connections:write.",
    method: "POST",
    path: "/api/public/elementor-connections/{id}/test-mode",
    input: { id: connectionId("Elementor connection") },
  });

  registerApiTool(server, client, {
    name: "disable-elementor-test-mode",
    description: "Switch test mode off (DELETE /api/public/elementor-connections/{id}/test-mode). Scope: connections:write.",
    method: "DELETE",
    path: "/api/public/elementor-connections/{id}/test-mode",
    input: { id: connectionId("Elementor connection") },
  });

  // Mailbox
  registerApiTool(server, client, {
    name: "list-mailbox-connections",
    description:
      "List the mailboxes of a campaign that are polled for lead mail, without passwords (GET /api/public/campaigns/{campaignId}/mailbox-connections). Needs the CRM leads module. Scope: connections:read.",
    path: "/api/public/campaigns/{campaignId}/mailbox-connections",
    input: { campaignId, ...page },
  });

  registerApiTool(server, client, {
    name: "get-mailbox-connection",
    description:
      "Get a mailbox with its last poll time and error (GET /api/public/mailbox-connections/{id}). hasPassword says whether a password is stored; the password itself is never returned. Scope: connections:read.",
    path: "/api/public/mailbox-connections/{id}",
    input: { id: connectionId("Mailbox") },
  });

  registerApiTool(server, client, {
    name: "create-mailbox-connection",
    description: `Add an IMAP mailbox to a campaign (POST /api/public/campaigns/{campaignId}/mailbox-connections). Use list-mailbox-folders-for-new-mailbox first to pick the folder. ${secretNote} Scope: connections:write.`,
    method: "POST",
    path: "/api/public/campaigns/{campaignId}/mailbox-connections",
    input: { campaignId, ...mailboxFields, password: z.string().min(1).max(255) },
  });

  registerApiTool(server, client, {
    name: "update-mailbox-connection",
    description: `Update a mailbox (PUT /api/public/mailbox-connections/{id}). Fields you leave out stay as they are; a blank or missing password keeps the stored one. ${secretNote} Scope: connections:write.`,
    method: "PUT",
    path: "/api/public/mailbox-connections/{id}",
    input: {
      id: connectionId("Mailbox"),
      name: mailboxFields.name.optional(),
      imapHost: mailboxFields.imapHost.optional(),
      imapPort: mailboxFields.imapPort.optional(),
      imapEncryption: mailboxFields.imapEncryption.optional(),
      username: mailboxFields.username.optional(),
      folder: mailboxFields.folder.optional(),
      lookbackDays: mailboxFields.lookbackDays.optional(),
      markAsRead: mailboxFields.markAsRead,
      everyMailIsLead: mailboxFields.everyMailIsLead,
      moveSpam: mailboxFields.moveSpam,
      movePlatformMail: mailboxFields.movePlatformMail,
      spamFilterContext: mailboxFields.spamFilterContext,
      isLive: mailboxFields.isLive,
      smtpHost: mailboxFields.smtpHost,
      smtpPort: mailboxFields.smtpPort,
      smtpEncryption: mailboxFields.smtpEncryption,
      smtpUsername: mailboxFields.smtpUsername,
      smtpPassword: mailboxFields.smtpPassword,
      password: z.string().max(255).optional(),
    },
  });

  registerApiTool(server, client, {
    name: "delete-mailbox-connection",
    description: "Delete a mailbox (DELETE /api/public/mailbox-connections/{id}). Scope: connections:write.",
    method: "DELETE",
    path: "/api/public/mailbox-connections/{id}",
    input: { id: connectionId("Mailbox") },
    destructive: true,
  });

  registerApiTool(server, client, {
    name: "test-mailbox-connection",
    description:
      "Test the connection of a saved mailbox (POST /api/public/mailbox-connections/{id}/test). Optional fields override the stored settings so changes can be tested before saving. A failure answers ok false with the reason. Scope: connections:write.",
    method: "POST",
    path: "/api/public/mailbox-connections/{id}/test",
    input: {
      id: connectionId("Mailbox"),
      imapHost: z.string().max(255).optional(),
      imapPort: z.number().int().min(1).max(65535).optional(),
      imapEncryption: z.enum(["ssl", "tls", "none"]).optional(),
      username: z.string().max(255).optional(),
      password: z.string().max(255).optional(),
      folder: z.string().max(255).optional(),
    },
  });

  registerApiTool(server, client, {
    name: "list-mailbox-folders",
    description:
      "List the IMAP folders of a saved mailbox (POST /api/public/mailbox-connections/{id}/folders). Answers 422 when the mailbox cannot be opened. Scope: connections:write.",
    method: "POST",
    path: "/api/public/mailbox-connections/{id}/folders",
    input: { id: connectionId("Mailbox") },
  });

  registerApiTool(server, client, {
    name: "list-mailbox-folders-for-new-mailbox",
    description:
      "List the IMAP folders of a mailbox that is not saved yet, to pick the folder before creating it (POST /api/public/campaigns/{campaignId}/mailbox-connections/folders). Answers 422 when the mailbox cannot be opened. Scope: connections:write.",
    method: "POST",
    path: "/api/public/campaigns/{campaignId}/mailbox-connections/folders",
    input: {
      campaignId,
      imapHost: z.string().min(1).max(255),
      imapPort: z.number().int().min(1).max(65535),
      imapEncryption: z.enum(["ssl", "tls", "none"]),
      username: z.string().min(1).max(255),
      password: z.string().max(255).optional(),
    },
  });

  registerApiTool(server, client, {
    name: "list-mailbox-not-spam-examples",
    description:
      'List what the spam filter learned from a mailbox, newest first (GET /api/public/mailbox-connections/{mailboxConnectionId}/not-spam-examples): mail the customer dragged into the folder "Foutief gemarkeerd als spam". Zentria put that mail back in the inbox and leaves mail from the same sender, or the same business domain, in the inbox from then on. The lead verdict does not change. At most 50 per mailbox. Scope: connections:read.',
    path: "/api/public/mailbox-connections/{mailboxConnectionId}/not-spam-examples",
    input: { mailboxConnectionId: connectionId("Mailbox"), ...page },
  });

  registerApiTool(server, client, {
    name: "delete-mailbox-not-spam-example",
    description:
      "Forget one learned mail, so the spam filter judges mail from that sender itself again (DELETE /api/public/mailbox-not-spam-examples/{id}). Scope: connections:write.",
    method: "DELETE",
    path: "/api/public/mailbox-not-spam-examples/{id}",
    input: { id: connectionId("Learned mail") },
    destructive: true,
  });

  // Voys numbers of a campaign
  registerApiTool(server, client, {
    name: "get-campaign-voys",
    description:
      "Get the Voys phone numbers of a campaign (GET /api/public/campaigns/{campaignId}/voys). Answers 404 when it has none. Scope: connections:read.",
    path: "/api/public/campaigns/{campaignId}/voys",
    input: { campaignId },
  });

  registerApiTool(server, client, {
    name: "set-campaign-voys",
    description:
      "Set the Voys phone numbers of a campaign, replacing the list (PUT /api/public/campaigns/{campaignId}/voys). Numbers in international format, for example +31851093749. Scope: connections:write.",
    method: "PUT",
    path: "/api/public/campaigns/{campaignId}/voys",
    input: { campaignId, phoneNumbers: z.array(z.string().regex(/^\+[1-9]\d{6,14}$/)).min(1) },
  });

  registerApiTool(server, client, {
    name: "delete-campaign-voys",
    description: "Remove the Voys phone numbers of a campaign (DELETE /api/public/campaigns/{campaignId}/voys). Scope: connections:write.",
    method: "DELETE",
    path: "/api/public/campaigns/{campaignId}/voys",
    input: { campaignId },
    destructive: true,
  });

  // All phone numbers of a campaign with their provider
  const phoneLine = z.object({
    number: z.string().regex(/^\+[1-9]\d{6,14}$/).describe("International format, for example +31851093749."),
    provider: z.enum(["voys", "tentelecom"]).describe("voys or tentelecom (10telecom)."),
  });

  registerApiTool(server, client, {
    name: "get-campaign-phone-lines",
    description:
      "Get all phone numbers of a campaign, each with the telephony provider that delivers its calls: voys or tentelecom (10telecom) (GET /api/public/campaigns/{campaignId}/phone-lines). Scope: connections:read.",
    path: "/api/public/campaigns/{campaignId}/phone-lines",
    input: { campaignId },
  });

  registerApiTool(server, client, {
    name: "set-campaign-phone-lines",
    description:
      "Replace all phone numbers of a campaign with a list of {number, provider} (PUT /api/public/campaigns/{campaignId}/phone-lines). Use this to move a number from Voys to 10telecom: send the full list with the new provider. An empty list removes every number. Scope: connections:write.",
    method: "PUT",
    path: "/api/public/campaigns/{campaignId}/phone-lines",
    input: { campaignId, lines: z.array(phoneLine) },
  });

  // Generic integrations
  const provider = z.enum(["wordpress", "google_search_console", "google_analytics", "google_ads"]);
  const googleKind = z.enum(["search_console", "analytics"]);

  registerApiTool(server, client, {
    name: "list-campaign-integrations",
    description:
      "List the generic integrations of a campaign (WordPress, Google Search Console, Google Analytics, Google Ads) (GET /api/public/campaigns/{campaignId}/integrations). Only the keys of the settings are returned, except for the Google providers: those also return resourceId, resourceName and googleAccountId, so existing links can be checked. Scope: connections:read.",
    path: "/api/public/campaigns/{campaignId}/integrations",
    input: { campaignId, ...page },
  });

  registerApiTool(server, client, {
    name: "get-campaign-integration",
    description:
      "Get a generic integration of a campaign (GET /api/public/campaign-integrations/{id}). Only the keys of the settings are returned; Google slots also give resourceId, resourceName and googleAccountId. Scope: connections:read.",
    path: "/api/public/campaign-integrations/{id}",
    input: { id: connectionId("Integration") },
  });

  registerApiTool(server, client, {
    name: "create-campaign-integration",
    description:
      "Add a generic integration to a campaign, one per provider (POST /api/public/campaigns/{campaignId}/integrations). For google_search_console, google_analytics and google_ads send config.resourceId: the Search Console site URL or sc-domain property, the GA4 property id, or the Ads customer id. Zentria checks that a Google login of the team can read it, picks that login and starts the import, like the campaign page. The campaign needs the website or SEO service (Ads: the Google Ads service). To link many campaigns at once on the domain of their site, use match-campaign-google-resources and link-campaign-google-resources. Scope: connections:write.",
    method: "POST",
    path: "/api/public/campaigns/{campaignId}/integrations",
    input: {
      campaignId,
      provider,
      config: z
        .record(z.string(), z.unknown())
        .optional()
        .describe("Settings of the integration. For the Google providers: {resourceId: \"sc-domain:example.nl\"} or {resourceId: \"123456789\"}."),
    },
  });

  registerApiTool(server, client, {
    name: "update-campaign-integration",
    description:
      "Update a generic integration: provider and settings, which replace the old settings (PUT /api/public/campaign-integrations/{id}). For the Google providers config.resourceId relinks the slot to another site or property. Scope: connections:write.",
    method: "PUT",
    path: "/api/public/campaign-integrations/{id}",
    input: { id: connectionId("Integration"), provider, config: z.record(z.string(), z.unknown()).optional() },
  });

  registerApiTool(server, client, {
    name: "delete-campaign-integration",
    description: "Delete a generic integration (DELETE /api/public/campaign-integrations/{id}). Scope: connections:write.",
    method: "DELETE",
    path: "/api/public/campaign-integrations/{id}",
    input: { id: connectionId("Integration") },
    destructive: true,
  });

  // Search Console sites and GA4 properties the team's Google logins can read
  registerApiTool(server, client, {
    name: "list-google-resources",
    description:
      "List the Search Console sites and GA4 properties the team's Google logins can read, the same list as the choice list on the campaign page (GET /api/public/google-resources). externalId is the value for config.resourceId in create-campaign-integration. Each row has hosts (domains: GA4 web stream address or a domain name), accounts (the Google logins that can read it) and linkedCampaignIds. Scope: connections:read.",
    path: "/api/public/google-resources",
    input: {
      kind: googleKind.optional().describe("Only Search Console or only GA4."),
      googleAccountId: z.number().int().positive().optional().describe("Only what this Google login can read."),
      status: z.enum(["active", "no_access", "all"]).optional().describe("active (default), no_access or all."),
      linked: z.boolean().optional().describe("true: only linked to a campaign, false: only not linked."),
      ...page,
      q: z.string().optional().describe("Search in name, id and domain."),
    },
  });

  registerApiTool(server, client, {
    name: "get-google-resource",
    description: "Get one Search Console site or GA4 property of the team (GET /api/public/google-resources/{id}). Scope: connections:read.",
    path: "/api/public/google-resources/{id}",
    input: { id: z.number().int().positive().describe("Id from list-google-resources (not the externalId).") },
  });

  // Search Console and GA4 matched on the domain of the customer's site
  registerApiTool(server, client, {
    name: "match-campaign-google-resources",
    description:
      "Dry run: match every campaign of the team that takes a website or SEO service to its Search Console site and GA4 property on the domain of the customer's site (form pages, mailbox domain, Business Profile website, GA4 web stream address). Saves nothing (GET /api/public/google-resource-matches). One row per campaign and kind with status match (exactly one fits), already_linked or doubt, and for a doubt the reason: no_domain, no_match, multiple_matches (see candidates), shared_domain (used by campaigns of several customers) or no_reader (no Google login can read it). totals counts them. Scope: connections:read.",
    path: "/api/public/google-resource-matches",
    input: {
      kind: googleKind.optional().describe("Only Search Console or only GA4. Both when left out."),
      status: z.enum(["match", "already_linked", "doubt"]).optional().describe("Only rows with this status, for example doubt for the list the team checks by hand."),
      campaignIds: z.string().optional().describe("Comma-separated campaign ids to limit the report to."),
    },
  });

  registerApiTool(server, client, {
    name: "link-campaign-google-resources",
    description:
      "Link every clear match of match-campaign-google-resources (status match) and leave doubtful cases and existing links alone (POST /api/public/google-resource-matches/link). Each new link starts its import. Returns the report with status linked for the new links. Run the dry run first and show it to the user. Scope: connections:write.",
    method: "POST",
    path: "/api/public/google-resource-matches/link",
    input: {
      kinds: z.array(googleKind).min(1).optional().describe("Which kinds to link. Both when left out."),
      campaignIds: z.array(z.number().int().positive()).max(500).optional().describe("Only these campaigns."),
    },
  });

  // Voys accounts of the team
  registerApiTool(server, client, {
    name: "list-crm-voys-connections",
    description:
      "List the Voys accounts of the team (API key and client uuid) without API keys (GET /api/public/crm/voys-connections). Needs the CRM leads module and the permission to manage Voys. Scope: connections:read.",
    path: "/api/public/crm/voys-connections",
    input: page,
  });

  registerApiTool(server, client, {
    name: "get-crm-voys-connection",
    description:
      "Get a Voys account of the team with its last poll time and error (GET /api/public/crm/voys-connections/{id}). hasApiKey says whether a key is stored; the key is never returned. Scope: connections:read.",
    path: "/api/public/crm/voys-connections/{id}",
    input: { id: connectionId("Voys account") },
  });

  registerApiTool(server, client, {
    name: "create-crm-voys-connection",
    description: `Add a Voys account to the team (POST /api/public/crm/voys-connections). The API key is write-only and never returned. Scope: connections:write.`,
    method: "POST",
    path: "/api/public/crm/voys-connections",
    input: {
      name: z.string().min(1).max(255),
      apiKey: z.string().min(8).max(512),
      clientUuid: z.string().min(1).max(128),
      isActive: z.boolean().optional().describe("Default true."),
    },
  });

  registerApiTool(server, client, {
    name: "update-crm-voys-connection",
    description:
      "Update a Voys account: name, clientUuid, isActive and apiKey (PUT /api/public/crm/voys-connections/{id}). A blank or missing apiKey keeps the stored key; fields you leave out stay as they are. Scope: connections:write.",
    method: "PUT",
    path: "/api/public/crm/voys-connections/{id}",
    input: {
      id: connectionId("Voys account"),
      name: z.string().min(1).max(255).optional(),
      apiKey: z.string().min(8).max(512).optional(),
      clientUuid: z.string().min(1).max(128).optional(),
      isActive: z.boolean().optional(),
    },
  });

  registerApiTool(server, client, {
    name: "delete-crm-voys-connection",
    description: "Delete a Voys account of the team (DELETE /api/public/crm/voys-connections/{id}). Scope: connections:write.",
    method: "DELETE",
    path: "/api/public/crm/voys-connections/{id}",
    input: { id: connectionId("Voys account") },
    destructive: true,
  });

  // 10telecom (TRiNG) connections of the team
  const tenantCode = z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/).describe("10telecom tenant code, for example T1234567890.");
  const baseUrl = z.string().url().max(255).describe("https address on tring.nu, default https://web2.tring.nu.");

  registerApiTool(server, client, {
    name: "list-crm-tentelecom-connections",
    description:
      "List the 10telecom connections of the team without API keys, with webhook URL and last poll, webhook and transcript times (GET /api/public/crm/tentelecom-connections). Needs the CRM leads module and the permission to manage telephony. Scope: connections:read.",
    path: "/api/public/crm/tentelecom-connections",
    input: page,
  });

  registerApiTool(server, client, {
    name: "get-crm-tentelecom-connection",
    description:
      "Get a 10telecom connection of the team (GET /api/public/crm/tentelecom-connections/{id}). hasApiKey says whether a key is stored; the key and the webhook secret are never returned. Scope: connections:read.",
    path: "/api/public/crm/tentelecom-connections/{id}",
    input: { id: connectionId("10telecom connection") },
  });

  registerApiTool(server, client, {
    name: "create-crm-tentelecom-connection",
    description:
      "Add a 10telecom connection to the team (POST /api/public/crm/tentelecom-connections). The API key is write-only. The webhook secret for 10telecom is shown in the app only. Scope: connections:write.",
    method: "POST",
    path: "/api/public/crm/tentelecom-connections",
    input: {
      name: z.string().min(1).max(255),
      tenantCode,
      apiKey: z.string().min(8).max(512),
      baseUrl: baseUrl.optional(),
      isActive: z.boolean().optional().describe("Default true."),
    },
  });

  registerApiTool(server, client, {
    name: "update-crm-tentelecom-connection",
    description:
      "Update a 10telecom connection: name, tenantCode, baseUrl, isActive and apiKey (PUT /api/public/crm/tentelecom-connections/{id}). A blank or missing apiKey keeps the stored key; fields you leave out stay as they are. Scope: connections:write.",
    method: "PUT",
    path: "/api/public/crm/tentelecom-connections/{id}",
    input: {
      id: connectionId("10telecom connection"),
      name: z.string().min(1).max(255).optional(),
      tenantCode: tenantCode.optional(),
      apiKey: z.string().min(8).max(512).optional(),
      baseUrl: baseUrl.optional(),
      isActive: z.boolean().optional(),
    },
  });

  registerApiTool(server, client, {
    name: "delete-crm-tentelecom-connection",
    description: "Delete a 10telecom connection of the team (DELETE /api/public/crm/tentelecom-connections/{id}). Scope: connections:write.",
    method: "DELETE",
    path: "/api/public/crm/tentelecom-connections/{id}",
    input: { id: connectionId("10telecom connection") },
    destructive: true,
  });
}

