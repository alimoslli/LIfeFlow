import { describe, expect, it } from "vitest";
import { handleMessage, McpToolError, type McpRuntime } from "@/server/hq/mcp";
import { CONNECTOR_TOOLS, connectorUrl, isConnectorSecretFormat } from "@/server/services/hq-connector";

/* The connector's protocol and the shape of its tools (owner, 2026-12-01). No database here. */

const rt: McpRuntime = {
  tools: CONNECTOR_TOOLS,
  call: async (tool) => {
    if (tool.name === "departments") throw new McpToolError("Plain words for the model.");
    if (tool.name === "team_now") throw new Error("select * from hq_keys where token_hash = 'abc' failed");
    return `ran ${tool.name}`;
  },
};
const rpc = (method: string, params?: unknown, id: number | null = 1) => handleMessage({ jsonrpc: "2.0", ...(id === null ? {} : { id }), method, params }, rt);

describe("the MCP protocol", () => {
  it("answers initialize with the client's version when known, else the newest, and says it has tools", async () => {
    const a = (await rpc("initialize", { protocolVersion: "2025-03-26" })) as {
      result: { protocolVersion: string; capabilities: object; serverInfo: { name: string } };
    };
    expect(a.result.protocolVersion).toBe("2025-03-26");
    expect(a.result.capabilities).toEqual({ tools: { listChanged: false } });
    expect(a.result.serverInfo.name).toBe("lifeflow-hq");
    const b = (await rpc("initialize", { protocolVersion: "1999-01-01" })) as { result: { protocolVersion: string } };
    expect(b.result.protocolVersion).toBe("2025-06-18");
  });

  it("gives a notification no reply, and a ping an empty result", async () => {
    expect(await rpc("notifications/initialized", undefined, null)).toBeNull();
    expect(await rpc("ping")).toEqual({ jsonrpc: "2.0", id: 1, result: {} });
  });

  it("lists exactly the six tools; only add_note_for_coo is a write", async () => {
    const r = (await rpc("tools/list")) as { result: { tools: { name: string; inputSchema: { type: string }; annotations: { readOnlyHint: boolean } }[] } };
    expect(r.result.tools.map((t) => t.name)).toEqual(["what_needs_ali", "departments", "recent_room", "team_now", "duet_notes", "add_note_for_coo"]);
    expect(r.result.tools.every((t) => t.inputSchema.type === "object")).toBe(true);
    expect(r.result.tools.filter((t) => !t.annotations.readOnlyHint).map((t) => t.name)).toEqual(["add_note_for_coo"]);
    const write = CONNECTOR_TOOLS.find((t) => t.name === "add_note_for_coo")!;
    expect(write.inputSchema).toMatchObject({
      required: ["text", "source"],
      properties: { source: { enum: ["ali", "duet"] }, urgency: { enum: ["low", "normal", "high"] } },
    });
  });

  it("returns a tool's text, shows only words written for the model, and hides any other error", async () => {
    const ok = (await rpc("tools/call", { name: "recent_room", arguments: {} })) as { result: { content: { type: string; text: string }[] } };
    expect(ok.result.content).toEqual([{ type: "text", text: "ran recent_room" }]);
    const said = (await rpc("tools/call", { name: "departments" })) as { result: { isError: boolean; content: { text: string }[] } };
    expect(said.result.isError).toBe(true);
    expect(said.result.content[0].text).toBe("Plain words for the model.");
    const hidden = (await rpc("tools/call", { name: "team_now" })) as { result: { isError: boolean; content: { text: string }[] } };
    expect(hidden.result.isError).toBe(true);
    expect(hidden.result.content[0].text).not.toMatch(/select|hq_keys|token/i);
  });

  it("refuses an unknown tool or method and a malformed message", async () => {
    expect(await rpc("tools/call", { name: "delete_everything" })).toMatchObject({ error: { code: -32602 } });
    expect(await rpc("resources/list")).toMatchObject({ error: { code: -32601 } });
    expect(await handleMessage("nope", rt)).toMatchObject({ error: { code: -32600 } });
    expect(await handleMessage({ jsonrpc: "1.0", id: 1, method: "ping" }, rt)).toMatchObject({ error: { code: -32600 } });
  });
});

describe("the connector secret and address", () => {
  const good = `lfc_${"A".repeat(43)}`;
  it("only the exact shape is ever looked up", () => {
    expect(isConnectorSecretFormat(good)).toBe(true);
    for (const bad of ["", "lfc_", `lfq_${"A".repeat(43)}`, `lfc_${"A".repeat(42)}`, `lfc_${"A".repeat(44)}`, `lfc_${"A".repeat(42)}/`, undefined, 7]) {
      expect(isConnectorSecretFormat(bad)).toBe(false);
    }
  });
  it("builds the address from settings, never from a request", () => {
    expect(connectorUrl(good, { APP_URL: "https://lifeflowweb.com/" })).toBe(`https://lifeflowweb.com/api/hq/mcp/${good}`);
    expect(connectorUrl(good, { APP_URL: "https://lifeflowweb.com", HQ_HOST: "hq.lifeflowweb.com" })).toBe(`https://hq.lifeflowweb.com/api/hq/mcp/${good}`);
    expect(connectorUrl(good, {})).toBeNull();
  });
});
