import { build } from "/workspace/LIfeFlow/node_modules/esbuild/lib/main.js";
import { writeFileSync, readFileSync } from "fs";
const R = "/workspace/LIfeFlow";
const stub = (code) => ({ contents: code, loader: "tsx", resolveDir: R });
const stubs = [
  [/^next\/navigation$/, `export const useRouter=()=>({push(){},refresh(){},replace(){}});export const usePathname=()=>"/";export const useSearchParams=()=>new URLSearchParams();`],
  [/actions$/, `export const toggleTaskAction=async()=>({ok:true});export const toggleAssignmentAction=async()=>({ok:true});export const toggleHandInAction=async()=>({ok:true});export const blockForEditAction=async()=>null;`],
  [/plan\/block-editor$/, `export const BlockSheet=()=>null;export type Block=any;`],
  [/\/pin-sheet$/, `export const PinSheet=()=>null;`],
  [/ui\/toaster$/, `export const toast=()=>{};`],
];
await build({
  entryPoints: [R + "/docs/design/2026-12-07-iphone-widget/src/real/harness.tsx"],
  bundle: true, format: "iife", outfile: "/tmp/claude-0/s/952659258577/scratchpad/real/h.js", platform: "browser", jsx: "automatic", logLevel: "error",
  tsconfig: R + "/tsconfig.json", define: { "process.env.NODE_ENV": '"production"' },
  loader: { ".css": "empty" },
  plugins: [{ name: "stubs", setup(b) { b.onResolve({ filter: /.*/ }, (a) => { for (const [re, code] of stubs) if (re.test(a.path)) { return { path: a.path, namespace: "stub" }; } }); b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => { for (const [re, code] of stubs) if (re.test(a.path)) return stub(code); }); } }],
});
const css = [readFileSync(R + "/src/components/day-clock/day-clock.css", "utf8"), readFileSync(R + "/src/components/desktop/desktop.css", "utf8")].join("\n");
writeFileSync("/tmp/claude-0/s/952659258577/scratchpad/real/h.css", readFileSync(R + "/docs/design/2026-12-07-iphone-widget/src/real/vars.css", "utf8") + "\n" + css);
writeFileSync("/tmp/claude-0/s/952659258577/scratchpad/real/h.html", `<!doctype html><meta charset=utf-8><link rel=stylesheet href="h.css"><style>html,body{margin:0;background:#888;font-family:Inter,system-ui,sans-serif}</style><div id=root></div><script src="h.js"></script>`);
console.log("built");
