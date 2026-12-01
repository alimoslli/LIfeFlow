import { NextResponse } from "next/server";
import { ipFromHeaders } from "@/server/auth/current-user";
import { getDb } from "@/server/db/client";
import { HqError } from "@/server/hq/validate";
import { handleMessage, McpToolError, type McpRuntime } from "@/server/hq/mcp";
import { enforceRateLimit, errorResponse, HttpError, readLimitedBody } from "@/server/http";
import { CONNECTOR_LIMITS, CONNECTOR_TOOLS, isConnectorSecretFormat, logConnectorUse, resolveConnectorLink } from "@/server/services/hq-connector";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
/** The same plain answer for a malformed, wrong or revoked link: nothing says which. */
const GONE = () => NextResponse.json({ error: "Not found." }, { status: 404, headers: NO_STORE });

/**
 * The HQ connector (owner, 2026-12-01): a remote MCP server over Streamable HTTP for Claude Duet. The secret in the address
 * is the only credential (public route in proxy.ts). A badly shaped secret is refused before anything is counted; a
 * well-shaped one counts against the address first, then, once found, against its link.
 */
export async function POST(req: Request, ctx: { params: Promise<{ secret: string }> }) {
  try {
    const { secret } = await ctx.params;
    if (!isConnectorSecretFormat(secret)) return GONE();
    await enforceRateLimit(`hq-mcp-ip:${ipFromHeaders(req.headers)}`, CONNECTOR_LIMITS.ip, 3600);
    const db = getDb();
    const link = await resolveConnectorLink(db, secret);
    if (!link) return GONE();
    await enforceRateLimit(`hq-mcp:${link.id}`, CONNECTOR_LIMITS.link, 3600);

    let body: unknown;
    try {
      body = JSON.parse(await readLimitedBody(req, 16_000));
    } catch (e) {
      if (e instanceof HttpError) throw e;
      return NextResponse.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400, headers: NO_STORE });
    }

    const rt: McpRuntime = {
      tools: CONNECTOR_TOOLS,
      call: async (tool, args) => {
        const t = CONNECTOR_TOOLS.find((x) => x.name === tool.name)!;
        try {
          if (!t.readOnly) await enforceRateLimit(`hq-mcp-write:${link.id}`, CONNECTOR_LIMITS.writes, 3600);
          const text = await t.run(db, args);
          if (t.readOnly) await logConnectorUse(db, t.name);
          return text;
        } catch (e) {
          if (e instanceof HqError || (e instanceof HttpError && e.status === 429)) throw new McpToolError(e.message);
          throw e;
        }
      },
    };

    // One message per request (spec 2025-06-18 dropped batching), so every limit counts one tool call per request.
    if (Array.isArray(body))
      return NextResponse.json(
        { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Send one message per request." } },
        { status: 400, headers: NO_STORE },
      );
    const reply = await handleMessage(body, rt);
    if (!reply) return new NextResponse(null, { status: 202, headers: NO_STORE });
    return NextResponse.json(reply, { headers: NO_STORE });
  } catch (e) {
    return errorResponse(e);
  }
}

/** Nothing streams from this server, so a GET (or a DELETE) is told so, as the spec allows. */
const NOT_ALLOWED = () => new NextResponse(null, { status: 405, headers: { Allow: "POST", ...NO_STORE } });
export const GET = NOT_ALLOWED;
export const DELETE = NOT_ALLOWED;
