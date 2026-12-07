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
