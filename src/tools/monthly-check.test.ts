import { describe, expect, it } from "vitest";
import { registerMonthlyCheckTools } from "./monthly-check.js";

type Call = { method?: string; path: string; query?: Record<string, unknown>; body?: unknown };

function monthlyCheckTools() {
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
  registerMonthlyCheckTools(server as never, client as never);

  return { calls, run: (name: string, input: Record<string, unknown>) => handlers.get(name)!(input) };
}

describe("monthly check tools", () => {
  it("lists the checks with the filters as query", async () => {
    const { calls, run } = monthlyCheckTools();
    await run("list-business-profile-monthly-checks", { period: "2026-12", status: "red", check: "posts", customerId: 4 });
    expect(calls[0]).toEqual({
      method: "GET",
      path: "/api/public/business-profiles/monthly-checks",
      query: { period: "2026-12", status: "red", check: "posts", customerId: 4 },
      body: undefined,
    });
  });

  it("reads one check and the summary of a month", async () => {
    const { calls, run } = monthlyCheckTools();
    await run("get-business-profile-monthly-check", { id: 7 });
    await run("get-business-profile-monthly-check-summary", { period: "2026-12" });
    expect(calls[0]).toMatchObject({ method: "GET", path: "/api/public/business-profiles/monthly-checks/7" });
    expect(calls[1]).toMatchObject({ method: "GET", path: "/api/public/business-profiles/monthly-checks/summary", query: { period: "2026-12" } });
  });

  it("sets and removes a status by hand with a PUT", async () => {
    const { calls, run } = monthlyCheckTools();
    await run("override-business-profile-monthly-check", { id: 7, status: "green", reason: "Klant is bewust gestopt met posten." });
    await run("override-business-profile-monthly-check", { id: 7, status: null, reason: "Toch niet." });
    expect(calls[0]).toEqual({
      method: "PUT",
      path: "/api/public/business-profiles/monthly-checks/7/override",
      query: undefined,
      body: { status: "green", reason: "Klant is bewust gestopt met posten." },
    });
    expect(calls[1]?.body).toEqual({ status: null, reason: "Toch niet." });
  });

  it("proposes a handbook change in the body", async () => {
    const { calls, run } = monthlyCheckTools();
    await run("propose-business-profile-check-handbook-change", { changes: { posts_red_days: 21, photos_enabled: false }, reason: "Posts vuren te vaak." });
    expect(calls[0]).toEqual({
      method: "POST",
      path: "/api/public/business-profiles/check-handbook/proposals",
      query: undefined,
      body: { changes: { posts_red_days: 21, photos_enabled: false }, reason: "Posts vuren te vaak." },
    });
  });

  it("creates, lists and withdraws an exception", async () => {
    const { calls, run } = monthlyCheckTools();
    await run("create-business-profile-check-exception", { locationId: 12, check: "bad_reviews", reason: "Klant wil dit niet.", endsOn: "2027-06-30" });
    await run("list-business-profile-check-exceptions", { locationId: 12, active: true });
    await run("withdraw-business-profile-check-exception", { id: 3 });
    expect(calls[0]).toMatchObject({
      method: "POST",
      path: "/api/public/business-profiles/check-exceptions",
      body: { locationId: 12, check: "bad_reviews", reason: "Klant wil dit niet.", endsOn: "2027-06-30" },
    });
    expect(calls[1]).toMatchObject({ method: "GET", query: { locationId: 12, active: true } });
    expect(calls[2]).toMatchObject({ method: "DELETE", path: "/api/public/business-profiles/check-exceptions/3" });
  });
});
