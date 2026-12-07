import { describe, expect, it } from "vitest";
import { registerSalesActivityTools } from "./sales-activities.js";
import { registerSalesAdminTools } from "./sales-admin.js";

type Call = { method?: string; path: string; body?: unknown };
type Tool = { schema: { parse: (input: unknown) => Record<string, unknown> }; run: (input: Record<string, unknown>) => Promise<unknown> };

function setup() {
  const calls: Call[] = [];
  const tools = new Map<string, Tool>();
  const server = {
    registerTool: (
      name: string,
      options: { inputSchema?: unknown },
      fn: (input: Record<string, unknown>) => Promise<unknown>,
    ) => {
      tools.set(name, { schema: options.inputSchema as Tool["schema"], run: fn });
    },
  };
  const client = {
    request: async (options: Call) => {
      calls.push(options);
      return { ok: true };
    },
  };
  registerSalesActivityTools(server as never, client as never);
  registerSalesAdminTools(server as never, client as never);

  return { calls, tools };
}

describe("sales activity tools with only a date", () => {
  it("sends dueDate when creating a task without a time", async () => {
    const { calls, tools } = setup();

    await tools.get("create-activity")!.run({ type: "task", title: "Reactie WhatsApp?", dealId: 4, dueDate: "2027-02-01" });

    expect(calls[0]).toMatchObject({
      method: "POST",
      path: "/api/public/sales/activities",
      body: { type: "task", title: "Reactie WhatsApp?", dealId: 4, dueDate: "2027-02-01" },
    });
  });

  it("sends dueDate: null to clear the date of a task without a time", async () => {
    const { calls, tools } = setup();

    await tools.get("update-activity")!.run({ id: 9, dueDate: null });

    expect(calls[0]).toMatchObject({ method: "PATCH", path: "/api/public/sales/activities/9", body: { dueDate: null } });
  });

  it("offers dueDate on creating a deal activity", () => {
    const { tools } = setup();
    const schema = tools.get("create-deal-activity")!.schema as unknown as { shape?: Record<string, unknown> };

    expect(Object.keys(schema.shape ?? schema)).toContain("dueDate");
  });
});
