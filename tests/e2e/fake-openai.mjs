// A tiny stand-in for the OpenAI Responses API used only by end-to-end tests.
// It speaks the real streaming wire format, so the app's actual OpenAI SDK
// code path is exercised. Behaviour is deterministic:
//   - a user message containing lines "/tool <name> <json>" -> function calls
//   - after tool outputs -> a text reply summarising them
//   - anything else -> a short canned reply
import http from "node:http";

const port = Number(process.env.FAKE_OPENAI_PORT ?? 4010);
let n = 0;
let emptyReads = false;
// What the last requests looked like, for the tests of "the skyling sees your screen": sizes and flags only. GET /__seen.
const seen = [];
const note = (body) => {
  const parts = (body.input ?? []).flatMap((i) => (Array.isArray(i.content) ? i.content : []));
  seen.push({
    format: body.text?.format?.name ?? null,
    images: parts.filter((c) => c.type === "input_image").length,
    imageChars: parts.filter((c) => c.type === "input_image").map((c) => (c.image_url ?? "").length),
    store: body.store,
    cap: body.max_output_tokens,
    model: body.model,
    effort: body.reasoning?.effort ?? null,
    coach: JSON.stringify(body.instructions ?? "").includes("You are looking at their screen"),
  });
  if (seen.length > 40) seen.shift();
};

// A client can hang up at any time (the tests drop connections on purpose); a write to it must never crash this server.
const alive = (res) => !res.destroyed && !res.writableEnded;
process.on("uncaughtException", (e) => console.error("[fake-openai] ignored", e?.message));

function sse(res, events) {
  if (!alive(res)) return;
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
  for (const e of events) {
    if (!alive(res)) return;
    res.write(`event: ${e.type}\ndata: ${JSON.stringify({ sequence_number: n++, ...e })}\n\n`);
  }
  if (alive(res)) res.end();
}

function respond(body) {
  const input = body.input ?? [];
  const last = input[input.length - 1];
  const id = `resp_${n}`;
  const message = (text) => ({
    type: "message",
    id: `msg_${n}`,
    role: "assistant",
    status: "completed",
    content: [{ type: "output_text", text, annotations: [] }],
  });
  const done = (output) => ({ type: "response.completed", response: { id, object: "response", status: "completed", output } });
  const textEvents = (text) => [
    ...text
      .match(/[\s\S]{1,24}/g)
      .map((delta) => ({ type: "response.output_text.delta", delta, item_id: `msg_${n}`, output_index: 0, content_index: 0, logprobs: [] })),
    done([message(text)]),
  ];
  // "Plan my week" (week-plan-phone.spec.ts): the plan in plain lines, then the booking it asks about, in one answer
  if (last?.type === "function_call_output" && input.findLast((i) => i.type === "function_call" && i.call_id === last.call_id)?.name === "plan_my_week") {
    const blocks = JSON.parse(last.output).data?.blocks ?? [];
    if (blocks.length) {
      // the sessions themselves are listed on the Confirm card, never in words
      const words = "Here's a week that fits around your classes and shifts.";
      const call = {
        type: "function_call",
        id: `fc_${n}_book`,
        call_id: `call_${n}_book`,
        name: "book_week_plan",
        arguments: JSON.stringify({ blocks: blocks.map(({ workId, date, start, end }) => ({ workId, date, start, end })) }),
        status: "completed",
      };
      const streamed = textEvents(words);
      return [...streamed.slice(0, -1), done([message(words), call])];
    }
  }
  if (last?.type === "function_call_output") {
    const outputs = input.filter((i) => i.type === "function_call_output").slice(-5);
    const lines = outputs.map((o) => {
      const r = JSON.parse(o.output);
      return r.ok ? `Done: ${JSON.stringify(r.data).slice(0, 300)}` : `Problem: ${r.error ?? JSON.stringify(r.data)}`;
    });
    return textEvents(lines.join("\n\n"));
  }
  const text =
    typeof last?.content === "string"
      ? last.content
      : (Array.isArray(last?.content) ? last.content : [])
          .filter((c) => c.type === "input_text")
          .map((c) => c.text)
          .join("\n");
  // "/incomplete": the model runs out of room part way (reasoning counts inside the output cap), like the real API's response.incomplete.
  if (text.includes("/incomplete")) {
    const partial = "Here is the start of your plan: ";
    return [
      { type: "response.output_text.delta", delta: partial, item_id: `msg_${n}`, output_index: 0, content_index: 0, logprobs: [] },
      {
        type: "response.incomplete",
        response: { id, object: "response", status: "incomplete", incomplete_details: { reason: "max_output_tokens" }, output: [message(partial)] },
      },
    ];
  }
  if (text.trim() === "Plan my week")
    return [done([{ type: "function_call", id: `fc_${n}_plan`, call_id: `call_${n}_plan`, name: "plan_my_week", arguments: "{}", status: "completed" }])];
  const calls = text
    .split("\n")
    .map((l) => l.match(/^\/tool\s+([a-z_]+)\s*(.*)$/))
    .filter(Boolean);
  if (calls.length) {
    return [
      done(
        calls.map((m, i) => ({
          type: "function_call",
          id: `fc_${n}_${i}`,
          call_id: `call_${n}_${i}`,
          name: m[1],
          arguments: m[2] || "{}",
          status: "completed",
        })),
      ),
    ];
  }
  const sawPicture = (Array.isArray(last?.content) ? last.content : []).some((c) => c.type === "input_image");
  return textEvents(`${sawPicture ? "I can see a picture of your screen. " : ""}Hello from the test model. You said: ${text.slice(0, 120)}`);
}

// ---- Web search (non-streaming requests that use the hosted web_search tool).
// Fixture data on example.com domains so nothing here can be mistaken for real prices.
const WEB = {
  default: {
    text: "Per Example Transit, the airport train runs every 10 minutes, takes 35 minutes and costs $11.45.",
    sources: [{ url: "https://transit.example.com/fares", title: "Fares | Example Transit" }],
  },
};

function webSearchResponse(body) {
  const id = `resp_${n++}`;
  const fmt = body.text?.format;
  const query = typeof body.input === "string" ? body.input : JSON.stringify(body.input);
  let text = WEB.default.text;
  let sources = WEB.default.sources;
  if (fmt?.type === "json_schema" && fixtures[fmt.name]) ({ text, sources } = fixtures[fmt.name](query));
  return {
    id,
    object: "response",
    status: "completed",
    output: [
      {
        type: "web_search_call",
        id: `ws_${id}`,
        status: "completed",
        action: { type: "search", query, sources: sources.map((s) => ({ type: "url", url: s.url })) },
      },
      {
        type: "message",
        id: `msg_${id}`,
        role: "assistant",
        status: "completed",
        content: [
          {
            type: "output_text",
            text,
            annotations: sources.map((s) => ({ type: "url_citation", url: s.url, title: s.title, start_index: 0, end_index: Math.min(10, text.length) })),
          },
        ],
      },
    ],
  };
}

// Smart inbox: reads the subject/filename and returns a fixed, realistic extraction.
function inboxExtract(body) {
  const text = JSON.stringify(body.input).toLowerCase();
  const today = new Date().toISOString().slice(0, 10);
  const none = { bill: null, receipt: null, school: null, travel: null, pay: null };
  const out = text.includes("receipt")
    ? { ...none, type: "receipt", summary: "Receipt from Target for $23.45.", receipt: { merchant: "Target", total_usd: 23.45, date: today } }
    : text.includes("bill")
      ? {
          ...none,
          type: "bill",
          summary: "Comcast internet bill, $64.99 due soon.",
          bill: { payee: "Comcast", amount_usd: 64.99, due_date: today, repeats: "monthly" },
        }
      : { ...none, type: "other", summary: "A note with nothing to file." };
  const id = `resp_${n++}`;
  return {
    id,
    object: "response",
    status: "completed",
    output: [
      {
        type: "message",
        id: `msg_${id}`,
        role: "assistant",
        status: "completed",
        content: [{ type: "output_text", text: JSON.stringify(out), annotations: [] }],
      },
    ],
  };
}

// Structured searches the app makes (savings finder, cancel help), keyed by schema name.
const fixtures = {
  // Two sourced cheaper plans, plus one whose price page wasn't cited (the app must drop it).
  savings_options: () => ({
    text: JSON.stringify({
      options: [
        {
          provider: "Example Mobile",
          plan: "Unlimited Basic",
          monthly_price_usd: 30,
          source_url: "https://mobile.example.com/plans",
          details: "Price with autopay; taxes extra.",
        },
        {
          provider: "Sample Wireless",
          plan: "15GB",
          monthly_price_usd: 20,
          source_url: "https://wireless.example.net/15gb",
          details: "12-month promo, then $25.",
        },
        { provider: "Unsourced Co", plan: "Cheap", monthly_price_usd: 5, source_url: "https://not-cited.example.org", details: "" },
      ],
    }),
    sources: [
      { url: "https://mobile.example.com/plans", title: "Plans | Example Mobile" },
      { url: "https://wireless.example.net/15gb", title: "15GB plan | Sample Wireless" },
    ],
  }),
};
globalThis.__lfWebFixtures = fixtures;

http
  .createServer((req, res) => {
    res.on("error", () => {});
    req.on("error", () => {});
    // a circled part with nothing dated in it: the reader finds no items (GET /__empty?on=1, off with on=0)
    if (req.method === "GET" && req.url?.startsWith("/__empty")) {
      emptyReads = new URL(req.url, "http://x").searchParams.get("on") === "1";
      return res.end("ok");
    }
    if (req.method === "GET" && req.url?.startsWith("/__seen")) {
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify(seen));
    }
    if (req.method === "GET") return res.end("ok");
    // the live voice call (WebRTC): the page posts its offer here with the short-lived client secret and gets an answer back. The
    // answer is a placeholder: the desktop tests replace the browser's peer connection with a scripted one (desktop/tests/fake-realtime.js),
    // so what this proves is the page, the session route, the AI gate and the tool relay, never a real model or a real call.
    if (req.url?.includes("/realtime/calls")) {
      const cors = {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "authorization, content-type",
        "access-control-allow-methods": "POST, OPTIONS",
      };
      if (req.method === "OPTIONS") {
        res.writeHead(204, cors);
        return res.end();
      }
      res.writeHead(req.headers.authorization === "Bearer ek_e2e_test" ? 201 : 401, { ...cors, "content-type": "application/sdp" });
      return res.end("v=0\r\ns=fake\r\n");
    }
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      if (req.headers.authorization !== "Bearer sk-e2e-test") {
        res.writeHead(401, { "content-type": "application/json" });
        return res.end(JSON.stringify({ error: { message: "bad key" } }));
      }
      if (req.url?.includes("/realtime/client_secrets")) {
        res.writeHead(200, { "content-type": "application/json" });
        return res.end(JSON.stringify({ value: "ek_e2e_test", expires_at: Math.floor(Date.now() / 1000) + 120, session: JSON.parse(raw).session }));
      }
      const body = JSON.parse(raw);
      if (req.url?.includes("/responses")) note(body);
      // a circled part of the screen (the schedule reader asked for due dates too): made-up shifts and due dates, nothing real is read
      if (!body.stream && body.text?.format?.name === "schedule_read" && body.text.format.schema?.properties?.deadlines) {
        const id = `resp_${n++}`;
        const day = (k) => new Date(Date.now() + k * 86_400_000).toISOString().slice(0, 10);
        const out = emptyReads
          ? { classes: [], jobs: [], deadlines: [] }
          : {
              classes: [],
              jobs: [
                {
                  name: "Campus Coffee",
                  weekly: [],
                  shifts: [1, 2, 3, 4].map((k) => ({ date: day(k), start_time: k % 2 ? "16:00" : "09:00", end_time: k % 2 ? "21:00" : "15:00" })),
                },
              ],
              deadlines: [
                { title: "Lab report", course: "BIO 110", kind: "lab", due_date: day(2), due_time: "23:59" },
                { title: "Reflection", course: null, kind: "assignment", due_date: day(3), due_time: null },
              ],
            };
        res.writeHead(200, { "content-type": "application/json" });
        return res.end(
          JSON.stringify({
            id,
            object: "response",
            status: "completed",
            usage: { input_tokens: 1200, output_tokens: 150 },
            output: [
              {
                type: "message",
                id: `msg_${id}`,
                role: "assistant",
                status: "completed",
                content: [{ type: "output_text", text: JSON.stringify(out), annotations: [] }],
              },
            ],
          }),
        );
      }
      // setup in the app: a made-up class schedule "read" from any picture (nothing real is read)
      if (!body.stream && body.text?.format?.name === "schedule_read") {
        const id = `resp_${n++}`;
        const out = {
          classes: [
            { name: "BIO 110", days: [1, 3, 5], start_time: "10:00", end_time: "10:50", location: "Room 210" },
            { name: "ENG 101", days: [2, 4], start_time: "13:00", end_time: "14:15", location: null },
          ],
          jobs: [],
        };
        res.writeHead(200, { "content-type": "application/json" });
        return res.end(
          JSON.stringify({
            id,
            object: "response",
            status: "completed",
            output: [
              {
                type: "message",
                id: `msg_${id}`,
                role: "assistant",
                status: "completed",
                content: [{ type: "output_text", text: JSON.stringify(out), annotations: [] }],
              },
            ],
          }),
        );
      }
      if (!body.stream && body.text?.format?.name === "inbox_extract") {
        res.writeHead(200, { "content-type": "application/json" });
        return res.end(JSON.stringify(inboxExtract(body)));
      }
      if (!body.stream && (body.tools ?? []).some((t) => t.type === "web_search")) {
        res.writeHead(200, { "content-type": "application/json" });
        return res.end(JSON.stringify(webSearchResponse(body)));
      }
      // "/slow <ms>" in the user's message holds the answer back, so tests can drop the connection while the server is still working.
      const slow = JSON.stringify(body.input ?? []).match(/\/slow (\d+)/);
      const events = respond(body);
      if (slow) {
        const timer = setTimeout(() => sse(res, events), Math.min(Number(slow[1]), 15_000));
        res.on("close", () => clearTimeout(timer));
      } else sse(res, events);
    });
  })
  .listen(port, "127.0.0.1", () => console.log(`fake openai on ${port}`));
