import type { MetadataRoute } from "next";

/**
 * Headquarters as its own installed web app (owner, 2026-12-07: "a different website that I can open and add to my home
 * screen"). Served on the HQ host only (app/manifest.ts); opens at /hq. public/hq/manifest-own.webmanifest is the same file
 * for the page link (hq-metadata.ts); tests/unit/site-host.test.ts keeps them equal.
 */
export function hqManifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "LifeFlow HQ",
    short_name: "HQ",
    description: "Headquarters: the team's room, and the one thing that needs you.",
    start_url: "/hq",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    theme_color: "#152643",
    background_color: "#152643",
    icons: [
      { src: "/hq/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/hq/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/hq/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
