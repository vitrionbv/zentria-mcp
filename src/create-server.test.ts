import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createServer } from "./create-server.js";
import { PACKAGE_NAME, PACKAGE_VERSION } from "./version.js";

const EXPECTED_TOOLS = [
  "get-me",
  "list-teams",
  "get-team",
  "list-tenants",
  "get-tenant",
  "list-todos",
  "create-todo",
  "get-todo",
  "update-todo",
  "delete-todo",
  "list-people",
  "create-person",
  "get-person",
  "update-person",
  "list-deals",
  "create-deal",
  "get-deal",
  "update-deal",
  "move-deal-stage",
  "list-notes",
  "create-note",
  "get-note",
  "update-note",
  "delete-note",
  "list-quotes",
  "get-quote",
  "create-quote",
  "create-quote-upload-link",
  "update-quote",
  "delete-quote",
  "list-sales-calls",
  "get-sales-call",
  "list-activities",
  "create-activity",
  "get-activity",
  "update-activity",
  "list-organizations",
  "create-organization",
  "get-organization",
  "update-organization",
  "list-pipelines",
  "get-pipeline",
  "get-default-pipeline",
  "list-forms",
  "create-form",
  "get-form",
  "update-form",
  "list-form-submissions",
  "get-form-submission",
  "list-customers",
  "create-customer",
  "get-customer",
  "update-customer",
  "archive-customer",
  "restore-customer",
  "list-crm-leads",
  "get-crm-lead",
  "approve-crm-lead",
  "reject-crm-lead",
  "list-crm-lead-value-categories",
  "list-crm-submissions",
  "get-crm-submission",
  "list-crm-calls",
  "get-crm-call",
  "list-stl-flows",
  "create-stl-flow",
  "create-stl-flows-batch",
  "get-stl-flow",
  "update-stl-flow",
  "delete-stl-flow",
  "list-stl-sms-templates",
  "create-stl-sms-template",
  "get-stl-sms-template",
  "update-stl-sms-template",
  "delete-stl-sms-template",
  "list-stl-leads",
  "get-stl-lead",
  "delete-stl-lead",
  "list-business-profile-locations",
  "get-business-profile-location",
  "list-business-profile-reviews",
  "dismiss-business-profile-review",
  "restore-business-profile-review",
  "list-business-profile-review-replies",
  "approve-business-profile-review-reply",
  "reject-business-profile-review-reply",
  "list-business-profile-changes",
  "accept-business-profile-change",
  "dismiss-business-profile-change",
  "reject-business-profile-change",
  "list-business-profile-posts",
  "create-business-profile-post",
  "delete-business-profile-post",
  "get-location-performance",
  "list-location-search-keywords",
  "list-webhooks",
  "create-webhook",
  "get-webhook",
  "update-webhook",
  "delete-webhook",
  "list-members",
  "get-member",
  "invite-member",
  "change-member-role",
  "get-settings",
  "get-integrations",
  "mail-list-accounts",
  "mail-get-account",
  "mail-send",
  "mail-get-message",
  "mail-list-messages",
  "get-campaign-status",
  "get-customer-status",
  "get-campaign-google-data",
  "get-campaign-search-console",
  "get-campaign-seo-results",
  "get-business-profile-grid",
  "list-business-profile-grid-runs",
  "get-business-profile-grid-run",
  "start-business-profile-grid-run",
  "set-business-profile-grid",
  "list-business-profile-service-pushes",
  "get-sales-attribution-report",
  "list-business-profile-monthly-checks",
  "get-business-profile-monthly-check",
  "get-business-profile-monthly-check-summary",
  "override-business-profile-monthly-check",
  "get-business-profile-check-handbook",
  "propose-business-profile-check-handbook-change",
  "list-business-profile-check-exceptions",
  "create-business-profile-check-exception",
  "withdraw-business-profile-check-exception",
];

import { scopesNamedIn } from "./create-server.js";

describe("scope aware tools", () => {
  beforeEach(() => {
    process.env.ZENTRIA_API_KEY = "test-key";
  });

  afterEach(() => {
    delete process.env.ZENTRIA_API_KEY;
  });

  it("reads the scopes named in a description", () => {
    expect(scopesNamedIn("List leads. Scope: crm:read.")).toEqual(["crm:read"]);
    expect(scopesNamedIn("Needs Scopes sales:read / sales-admin:write")).toEqual(["sales:read", "sales-admin:write"]);
    expect(scopesNamedIn("No scope named here")).toEqual([]);
    expect(scopesNamedIn("Uses the crm:read data but names no scope")).toEqual([]);
  });

  it("registers only the tools the token has a scope for", () => {
    const all = listRegisteredToolNames(createServer());
    const readOnly = listRegisteredToolNames(createServer({ scopes: ["crm:read", "customers:read"] }));

    expect(readOnly.length).toBeLessThan(all.length);
    expect(readOnly).toContain("list-crm-leads");
    expect(readOnly).toContain("list-customers");
    expect(readOnly).not.toContain("approve-crm-lead");
    expect(readOnly).not.toContain("create-customer");
    expect(readOnly).not.toContain("list-deals");
  });

  it("lists mail-send only for a token with mail:write", () => {
    const readOnly = listRegisteredToolNames(createServer({ scopes: ["mail:read"] }));
    const sender = listRegisteredToolNames(createServer({ scopes: ["mail:write"] }));

    expect(readOnly).toContain("mail-list-messages");
    expect(readOnly).not.toContain("mail-send");
    expect(sender).toContain("mail-send");
    expect(sender).not.toContain("mail-list-messages");
  });

  it("lists the status tools for a token with only one of their section scopes, and grid runs only with the admin scope", () => {
    const dashboard = listRegisteredToolNames(createServer({ scopes: ["dashboard:read"] }));
    const reader = listRegisteredToolNames(createServer({ scopes: ["business-profiles:read"] }));
    const admin = listRegisteredToolNames(createServer({ scopes: ["business-profiles-admin:write"] }));

    expect(dashboard).toContain("get-campaign-status");
    expect(dashboard).toContain("get-customer-status");
    expect(reader).toContain("get-business-profile-grid");
    expect(reader).not.toContain("start-business-profile-grid-run");
    expect(admin).toContain("start-business-profile-grid-run");
    expect(reader).not.toContain("set-business-profile-grid");
    expect(admin).toContain("set-business-profile-grid");
    expect(reader).toContain("list-business-profile-monthly-checks");
    expect(reader).not.toContain("propose-business-profile-check-handbook-change");
    expect(admin).toContain("propose-business-profile-check-handbook-change");
    expect(admin).toContain("create-business-profile-check-exception");
  });

  it("registers every tool when the token lists no scopes", () => {
    expect(listRegisteredToolNames(createServer({ scopes: [] })).length).toBe(listRegisteredToolNames(createServer()).length);
  });
});

describe("createServer", () => {
  beforeEach(() => {
    process.env.ZENTRIA_API_KEY = "test-key";
  });

  afterEach(() => {
    delete process.env.ZENTRIA_API_KEY;
  });

  it("creates a server with the package identity", () => {
    const server = createServer();
    expect(server).toBeTruthy();
    const info = (
      server as unknown as { serverInfo?: { name: string; version: string } }
    ).serverInfo;
    if (info) {
      expect(info.name).toBe(PACKAGE_NAME);
      expect(info.version).toBe(PACKAGE_VERSION);
    }
  });

  it("registers kebab-case tools for every public API operation", () => {
    const server = createServer();
    const tools = listRegisteredToolNames(server);
    for (const name of EXPECTED_TOOLS) {
      expect(tools, `missing tool ${name}`).toContain(name);
    }
    expect(new Set(tools).size, "duplicate tool names").toBe(tools.length);
    for (const name of tools) {
      expect(name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });
});

function listRegisteredToolNames(server: unknown): string[] {
  const candidate = server as {
    _registeredTools?: Record<string, unknown>;
    _tools?: Record<string, unknown>;
    tools?: Map<string, unknown> | Record<string, unknown>;
  };

  if (candidate._registeredTools) {
    return Object.keys(candidate._registeredTools);
  }
  if (candidate._tools) {
    return Object.keys(candidate._tools);
  }
  if (candidate.tools instanceof Map) {
    return [...candidate.tools.keys()];
  }
  if (candidate.tools && typeof candidate.tools === "object") {
    return Object.keys(candidate.tools);
  }

  throw new Error("Unable to inspect registered MCP tools");
}
