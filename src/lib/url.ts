import { headers } from "next/headers";

/** Endereço oficial do site. */
export const SITE_URL = "https://agendadodente.com.br";

/** Endereço do site (ex.: https://agenda-do-dente.vercel.app), a partir da requisição. */
export async function siteOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
