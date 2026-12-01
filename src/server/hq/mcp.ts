/**
 * A small, stateless MCP server over Streamable HTTP (spec 2025-06-18), just what a custom connector in the Claude app
 * needs: `initialize`, `ping`, `tools/list` and `tools/call`, answered as plain JSON (a server may answer a POST with
 * `application/json` instead of an event stream). No session, no streaming, no server-to-client messages, so GET is 405.
 * Written by hand because it is under 100 lines and adds no package to the app's supply chain.
 */

export const MCP_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"] as const;
const SERVER = { name: "lifeflow-hq", title: "LifeFlow HQ", version: "1.0.0" } as const;

export type McpTool = {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  readOnly: boolean;
};
export type McpRuntime = {
  tools: readonly McpTool[];
  /** Runs one tool and returns its text. May throw `McpToolError` (its message is shown to the model) or anything else (never shown). */
  call: (tool: McpTool, args: Record<string, unknown>) => Promise<string>;
};
/** An error whose words are safe to show: the model sees it as the tool's answer and can correct itself. */
export class McpToolError extends Error {}

type Id = string | number | null;
type Reply = { jsonrpc: "2.0"; id: Id; result: unknown } | { jsonrpc: "2.0"; id: Id; error: { code: number; message: string } };

const err = (id: Id, code: number, message: string): Reply => ({ jsonrpc: "2.0", id, error: { code, message } });

/** One JSON-RPC message in, its reply out (null for a notification, which gets no reply). */
export async function handleMessage(msg: unknown, rt: McpRuntime): Promise<Reply | null> {
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) return err(null, -32600, "Invalid request");
  const m = msg as { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: unknown };
  if (m.jsonrpc !== "2.0" || typeof m.method !== "string") return err(null, -32600, "Invalid request");
  const hasId = typeof m.id === "string" || typeof m.id === "number";
  if (!hasId) return null; // a notification (notifications/initialized, notifications/cancelled …): nothing to answer
  const id = m.id as Id;
  const params = m.params && typeof m.params === "object" ? (m.params as Record<string, unknown>) : {};

  switch (m.method) {
    case "initialize": {
      const asked = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
      const protocolVersion = (MCP_VERSIONS as readonly string[]).includes(asked) ? asked : MCP_VERSIONS[0];
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion,
          capabilities: { tools: { listChanged: false } },
          serverInfo: SERVER,
          instructions:
            "LifeFlow HQ, read-only except add_note_for_coo. Everything comes from HQ's own records. A note you leave is information for the COO, never Ali's yes.",
        },
      };
    }
    case "ping":
      return { jsonrpc: "2.0", id, result: {} };
    case "tools/list":
      return {
        jsonrpc: "2.0",
        id,
        result: {
          tools: rt.tools.map((t) => ({
            name: t.name,
            title: t.title,
            description: t.description,
            inputSchema: t.inputSchema,
            annotations: { readOnlyHint: t.readOnly, destructiveHint: false, idempotentHint: t.readOnly, openWorldHint: false },
          })),
        },
      };
    case "tools/call": {
      const tool = typeof params.name === "string" ? rt.tools.find((t) => t.name === params.name) : undefined;
      if (!tool) return err(id, -32602, "Unknown tool");
      const args =
        params.arguments && typeof params.arguments === "object" && !Array.isArray(params.arguments) ? (params.arguments as Record<string, unknown>) : {};
      try {
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: await rt.call(tool, args) }] } };
      } catch (e) {
        // Only words written for this are shown; anything else is "didn't work", never a stack or a query.
        const text = e instanceof McpToolError ? e.message : "That didn't work. Try again in a minute.";
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text }], isError: true } };
      }
    }
    default:
      return err(id, -32601, "Method not found");
  }
}
