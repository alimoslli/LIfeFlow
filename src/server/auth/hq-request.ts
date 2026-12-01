import "server-only";
import { headers } from "next/headers";
import { cleanHost, hqHostFrom } from "@/lib/hq-host";

/** The request's own host (the same header the proxy reads). */
export const requestHost = (h: Headers) => cleanHost(h.get("x-forwarded-host") ?? h.get("host"));

/** True when this request came in on Headquarters' own address (HQ_HOST set and the host header is it). */
export async function onHqHost(): Promise<boolean> {
  const hq = hqHostFrom();
  return !!hq && requestHost(await headers()) === hq;
}
