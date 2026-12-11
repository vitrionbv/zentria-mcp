import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createServer } from "../create-server.js";
import { registerReviewTools } from "./reviews.js";

type Call = { method?: string; path: string; query?: Record<string, unknown>; body?: unknown };

function reviewTools() {
  const calls: Call[] = [];
  const handlers = new Map<string, (input: Record<string, unknown>) => Promise<unknown>>();
  const server = {
    registerTool: (name: string, _options: unknown, fn: (input: Record<string, unknown>) => Promise<unknown>) => {
      handlers.set(name, fn);
    },
  };
  const client = {
    request: async (request: Call) => {
      calls.push(request);
      return [];
    },
  };
  registerReviewTools(server as never, client as never);

  return { calls, run: (name: string, input: Record<string, unknown>) => handlers.get(name)!(input) };
}

describe("review request overview", () => {
  beforeEach(() => {
    process.env.ZENTRIA_API_KEY = "test-key";
  });

  afterEach(() => {
    delete process.env.ZENTRIA_API_KEY;
  });

  it("lists the requests of all customers with the filters as query", async () => {
    const { calls, run } = reviewTools();
    await run("list-all-review-requests", { from: "2026-12-01", customerId: 7, outcome: "review_placed", itemsPerPage: 50 });

    expect(calls[0]).toMatchObject({
      path: "/api/public/review-requests",
      query: { from: "2026-12-01", customerId: 7, outcome: "review_placed", itemsPerPage: 50 },
    });
  });

  it("reads the totals per campaign", async () => {
    const { calls, run } = reviewTools();
    await run("get-review-request-campaign-totals", { campaignId: 3 });

    expect(calls[0]).toMatchObject({ path: "/api/public/review-requests/campaign-totals", query: { campaignId: 3 } });
  });

  it("is listed for a token with reviews:read", () => {
    const server = createServer({ scopes: ["reviews:read"] }) as unknown as { _registeredTools: Record<string, unknown> };

    expect(Object.keys(server._registeredTools)).toEqual(
      expect.arrayContaining(["list-all-review-requests", "get-review-request-campaign-totals"]),
    );
  });
});
