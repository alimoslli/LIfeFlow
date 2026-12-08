import type { NextConfig } from "next";
import { configRedirects } from "./src/lib/places";
import { contentSecurityPolicy } from "./src/lib/csp";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self)" },
  { key: "Content-Security-Policy", value: contentSecurityPolicy() },
];

const nextConfig: NextConfig = {
  // Every page shows one user's private, frequently-changing data, so we
  // render per request instead of using Cache Components (see docs/adr/0002).
  cacheComponents: false,
  poweredByHeader: false,
  // highs loads its WebAssembly from its own folder at run time (the week planner, ADR 0038), so it stays a plain package
  serverExternalPackages: ["pg", "highs"],
  // and its .wasm must ship with the skyling's routes, where the planner runs
  outputFileTracingIncludes: { "/api/jarvis/**": ["./node_modules/highs/build/highs.wasm"] },
  experimental: {
    serverActions: { bodySizeLimit: "6mb" },
    // Tabs feel instant: a page you've seen in the last 2 minutes opens from the browser's copy, and fully
    // prefetched tabs stay fresh for 5. Any save (server action) clears this cache, so changes always show. The chat page
    // opts out (unstable_dynamicStaleTime = 0): a chat changes without a save.
    staleTimes: { dynamic: 120, static: 300 },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // Pages merged in the owner's reset (2026-11-10, the page map): old addresses keep working. Done here rather than in the
  // page, because a page under a streamed loading screen can't redirect before it starts sending. The query string goes along.
  async redirects() {
    return [
      // merge 9: an old chat opens inside the one chat
      { source: "/jarvis/:id([0-9a-fA-F-]{36})", destination: "/jarvis?c=:id", permanent: false },
      // The widget and Live Activity open Today by this link (the query, ?stop=, is kept)
      { source: "/today", destination: "/", permanent: false },
      // Moved places (Ideas, memory, Filed): one hop each, from the one list of places in src/lib/places.ts
      ...configRedirects(),
    ];
  },
};

export default nextConfig;
