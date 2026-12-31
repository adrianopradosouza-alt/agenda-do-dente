import { headers } from "next/headers";

/** Endereço oficial do site. */
export const SITE_URL = "https://agendadodente.com.br";

/** Endereço antigo. Continua no ar, porque há links de agendamento em uso, mas não aparece em links novos. */
const OLD_HOST = "agenda-do-dente.vercel.app";

/** Endereço usado nos links que o sistema mostra: o oficial em produção, o da requisição em testes. */
export async function siteOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  if (host === OLD_HOST) return SITE_URL;
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
