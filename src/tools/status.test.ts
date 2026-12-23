import { describe, expect, it } from "vitest";
import { registerStatusTools } from "./status.js";

type Call = { method?: string; path: string; query?: Record<string, unknown>; body?: unknown };

function statusTools() {
  const calls: Call[] = [];
  const handlers = new Map<string, (input: Record<string, unknown>) => Promise<unknown>>();
  const server = {
    registerTool: (name: string, _options: unknown, fn: (input: Record<string, unknown>) => Promise<unknown>) => {
      handlers.set(name, fn);
    },
  };
  const client = {
    request: async (options: Call) => {
      calls.push(options);
      return { ok: true };
    },
  };
  registerStatusTools(server as never, client as never);

  return { calls, run: (name: string, input: Record<string, unknown>) => handlers.get(name)!(input) };
}

describe("status tools", () => {
  it("asks the campaign status with the period as query", async () => {
    const { calls, run } = statusTools();
    await run("get-campaign-status", { id: 12, period: "last_90" });
    expect(calls[0]).toEqual({ method: "GET", path: "/api/public/campaigns/12/status", query: { period: "last_90" }, body: undefined });
  });

  it("asks the search console history with its filters as query", async () => {
    const { calls, run } = statusTools();
    await run("get-campaign-search-console", { id: 12, by: "query", page: "/contact/", limit: 50 });
    expect(calls[0]).toEqual({ method: "GET", path: "/api/public/campaigns/12/search-console", query: { by: "query", page: "/contact/", limit: 50 }, body: undefined });
  });

  it("asks the seo results with its switches as query", async () => {
    const { calls, run } = statusTools();
    await run("get-campaign-seo-results", { id: 12, withoutLeads: true, sort: "leads" });
    expect(calls[0]).toEqual({ method: "GET", path: "/api/public/campaigns/12/seo-results", query: { withoutLeads: true, sort: "leads" }, body: undefined });
  });

  it("starts a grid run with a POST to the location", async () => {
    const { calls, run } = statusTools();
    await run("start-business-profile-grid-run", { locationId: 5 });
    expect(calls[0]).toMatchObject({ method: "POST", path: "/api/public/business-profiles/locations/5/grid/run" });
  });

  it("sends the cheap mode of a grid run in the body", async () => {
    const { calls, run } = statusTools();
    await run("start-business-profile-grid-run", { locationId: 5, mode: "standard" });
    expect(calls[0]).toMatchObject({ method: "POST", path: "/api/public/business-profiles/locations/5/grid/run", body: { mode: "standard" } });
  });

  it("sets the grid of a location with a PUT and only the sent fields", async () => {
    const { calls, run } = statusTools();
    await run("set-business-profile-grid", { locationId: 5, keywords: ["airco installeren", "airco kopen"], radiusKm: 8 });
    expect(calls[0]).toMatchObject({
      method: "PUT",
      path: "/api/public/business-profiles/locations/5/grid",
      body: { keywords: ["airco installeren", "airco kopen"], radiusKm: 8 },
    });
    expect(calls[0].body).not.toHaveProperty("size");
  });

  it("sends the source and depth of a grid run in the body", async () => {
    const { calls, run } = statusTools();
    await run("start-business-profile-grid-run", { locationId: 5, source: "search", depth: 10 });
    expect(calls[0]).toMatchObject({ method: "POST", path: "/api/public/business-profiles/locations/5/grid/run", body: { source: "search", depth: 10 } });

    await run("start-business-profile-grid-run", { locationId: 5, source: "maps", mode: "standard" });
    expect(calls[1]).toMatchObject({ body: { source: "maps", mode: "standard" } });
  });

  it("filters grid runs on campaign and keyword", async () => {
    const { calls, run } = statusTools();
    await run("list-business-profile-grid-runs", { campaignId: 3, keyword: "dakdekker", page: 2 });
    expect(calls[0]?.query).toEqual({ campaignId: 3, keyword: "dakdekker", page: 2 });
  });
});
