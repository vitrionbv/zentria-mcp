import { describe, expect, it } from "vitest";
import { registerSalesQuoteTools } from "./sales-quotes.js";

type Call = { method?: string; path: string; body?: unknown };
type Tool = { schema: { parse: (input: unknown) => Record<string, unknown> }; run: (input: Record<string, unknown>) => Promise<unknown> };

function setup() {
  const calls: Call[] = [];
  const tools = new Map<string, Tool>();
  const server = {
    registerTool: (name: string, options: { inputSchema?: unknown }, fn: (input: Record<string, unknown>) => Promise<unknown>) => {
      tools.set(name, { schema: options.inputSchema as Tool["schema"], run: fn });
    },
  };
  const client = {
    request: async (options: Call) => {
      calls.push(options);
      return { ok: true };
    },
  };
  registerSalesQuoteTools(server as never, client as never);

  return { calls, tools };
}

describe("update-quote", () => {
  it("sends only the details that are given", async () => {
    const { calls, tools } = setup();
    const tool = tools.get("update-quote")!;
    const input = tool.schema.parse({
      id: 12,
      recipientEmail: "kees@voorbeeld.nl",
      highlights: ["Geen abonnement"],
      reminderDays: [3, 7],
      validUntil: "2027-01-15",
    });

    await tool.run(input);

    expect(calls[0]).toEqual({
      method: "PATCH",
      path: "/api/public/sales/quotes/12",
      body: { recipientEmail: "kees@voorbeeld.nl", highlights: ["Geen abonnement"], reminderDays: [3, 7], validUntil: "2027-01-15" },
    });
  });

  it("refuses a date that is not Y-m-d and too many reminders", () => {
    const { tools } = setup();
    const schema = tools.get("update-quote")!.schema;

    expect(() => schema.parse({ id: 1, validUntil: "15-01-2027" })).toThrow();
    expect(() => schema.parse({ id: 1, reminderDays: [1, 2, 3, 4, 5, 6] })).toThrow();
  });
});
