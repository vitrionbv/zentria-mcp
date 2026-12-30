import { describe, expect, it } from "vitest";
import { registerCrmTools } from "./crm.js";

type Call = { method?: string; path: string; query?: Record<string, unknown>; body?: unknown };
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
  registerCrmTools(server as never, client as never);

  return { calls, tools };
}

describe("update-crm-lead-contact", () => {
  it("clears a field with null and leaves out a field that is not given", async () => {
    const { calls, tools } = setup();
    const tool = tools.get("update-crm-lead-contact")!;

    await tool.run(tool.schema.parse({ id: 12, companyName: null }));

    expect(calls[0]).toMatchObject({ method: "PUT", path: "/api/public/crm/leads/12/contact" });
    expect(calls[0].body).toEqual({ companyName: null });
  });
});

describe("list-crm-leads", () => {
  it("lists the open leads the AI was not sure about", async () => {
    const { calls, tools } = setup();
    const tool = tools.get("list-crm-leads")!;

    await tool.run(tool.schema.parse({ workbenchQueue: "extra_check" }));

    expect(calls[0]).toMatchObject({ path: "/api/public/crm/leads", query: { workbenchQueue: "extra_check" } });
  });
});
