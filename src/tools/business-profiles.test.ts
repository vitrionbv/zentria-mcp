import { describe, expect, it } from "vitest";
import { registerBusinessProfileTools } from "./business-profiles.js";

function businessProfileTools() {
  const descriptions = new Map<string, string>();
  const server = {
    registerTool: (name: string, options: { description?: string }) => {
      descriptions.set(name, options.description ?? "");
    },
  };
  registerBusinessProfileTools(server as never, { request: async () => ({}) } as never);

  return descriptions;
}

describe("business profile location tools", () => {
  it("describe the public review count next to the count Zentria reads", () => {
    const descriptions = businessProfileTools();

    for (const name of ["list-business-profile-locations", "get-business-profile-location"]) {
      expect(descriptions.get(name)).toContain("publicReviewsCount");
      expect(descriptions.get(name)).toContain("publicRating");
      expect(descriptions.get(name)).toContain("reviewsCount");
    }
  });
});

describe("business profile review reply tools", () => {
  function captureRequests() {
    const handlers = new Map<string, (input: Record<string, unknown>) => Promise<unknown>>();
    const descriptions = new Map<string, string>();
    const requests: Array<Record<string, unknown>> = [];
    const server = {
      registerTool: (
        name: string,
        options: { description?: string },
        handler: (input: Record<string, unknown>) => Promise<unknown>,
      ) => {
        descriptions.set(name, options.description ?? "");
        handlers.set(name, handler);
      },
    };
    const client = {
      request: async (request: Record<string, unknown>) => {
        requests.push(request);

        return {};
      },
    };
    registerBusinessProfileTools(server as never, client as never);

    return { handlers, descriptions, requests };
  }

  it("approves safe drafts with a confirmed count and explains what is skipped", async () => {
    const { handlers, descriptions, requests } = captureRequests();

    expect(descriptions.get("approve-safe-business-profile-review-replies")).toContain("1 to 3 star drafts are never sent");
    expect(descriptions.get("approve-safe-business-profile-review-replies")).toContain("Scope: business-profiles:write.");

    await handlers.get("approve-safe-business-profile-review-replies")?.({ confirmCount: 3, locationId: 7 });

    expect(JSON.stringify(requests[0])).toContain("/review-replies/approve-safe");
    expect(JSON.stringify(requests[0])).toContain('"confirmCount":3');
  });

  it("lists the for customer queue of reviews", async () => {
    const { handlers, requests } = captureRequests();

    await handlers.get("list-business-profile-reviews")?.({ forCustomer: true });

    expect(JSON.stringify(requests[0])).toContain('"for_customer":"true"');
  });

  it("searches posts on text", async () => {
    const { handlers, requests } = captureRequests();

    await handlers.get("list-business-profile-posts")?.({ q: "dakgoot", locationId: 3 });

    expect(requests[0]).toMatchObject({ query: { q: "dakgoot", location_id: 3 } });
  });

  it("lists reviews from before a date", async () => {
    const { handlers, requests } = captureRequests();

    await handlers.get("list-business-profile-reviews")?.({ before: "2025-12-24" });

    expect(JSON.stringify(requests[0])).toContain('"before":"2025-12-24"');
  });

  it.each([
    ["bulk-dismiss-business-profile-reviews", "/reviews/bulk-dismiss"],
    ["bulk-restore-business-profile-reviews", "/reviews/bulk-restore"],
    ["bulk-reject-business-profile-review-replies", "/review-replies/bulk-reject"],
    ["bulk-reopen-business-profile-review-replies", "/review-replies/bulk-reopen"],
    ["generate-business-profile-review-reply-drafts", "/reviews/generate-drafts"],
  ])("%s sends the given ids", async (name, path) => {
    const { handlers, descriptions, requests } = captureRequests();

    await handlers.get(name)?.({ ids: [4, 5] });

    expect(descriptions.get(name)).toContain("Scope: business-profiles:write.");
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ method: "POST", body: { ids: [4, 5] } });
    expect(String(requests[0].path)).toMatch(new RegExp(`${path}$`));
  });
});
