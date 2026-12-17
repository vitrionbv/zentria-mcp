import { describe, expect, it } from "vitest";
import { registerConnectionTools } from "./connections.js";

type Call = { method?: string; path: string; query?: Record<string, unknown>; body?: unknown };

function connectionTools() {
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
  registerConnectionTools(server as never, client as never);

  return { calls, run: (name: string, input: Record<string, unknown>) => handlers.get(name)!(input) };
}

describe("google resource matching tools", () => {
  it("asks the dry run with the filters as query", async () => {
    const { calls, run } = connectionTools();
    await run("match-campaign-google-resources", { kind: "analytics", status: "doubt" });
    expect(calls[0]).toEqual({ method: "GET", path: "/api/public/google-resource-matches", query: { kind: "analytics", status: "doubt" }, body: undefined });
  });

  it("links the clear matches with a POST and the limits in the body", async () => {
    const { calls, run } = connectionTools();
    await run("link-campaign-google-resources", { kinds: ["search_console"], campaignIds: [4, 5] });
    expect(calls[0]).toMatchObject({
      method: "POST",
      path: "/api/public/google-resource-matches/link",
      body: { kinds: ["search_console"], campaignIds: [4, 5] },
    });
  });

  it("sends the resource id of a Google integration in the settings", async () => {
    const { calls, run } = connectionTools();
    await run("create-campaign-integration", { campaignId: 7, provider: "google_analytics", config: { resourceId: "123456" } });
    expect(calls[0]).toMatchObject({
      method: "POST",
      path: "/api/public/campaigns/7/integrations",
      body: { provider: "google_analytics", config: { resourceId: "123456" } },
    });
  });

  it("lists the google resources with the filters as query", async () => {
    const { calls, run } = connectionTools();
    await run("list-google-resources", { kind: "analytics", googleAccountId: 3, linked: false });
    expect(calls[0]).toEqual({ method: "GET", path: "/api/public/google-resources", query: { kind: "analytics", googleAccountId: 3, linked: false }, body: undefined });
  });
});
