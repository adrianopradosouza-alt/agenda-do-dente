import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/url";

/**
 * Mantém os buscadores fora das áreas com login.
 * O link de agendamento (/agendar) não entra aqui: ele já pede "noindex" na própria página,
 * e bloqueá-lo impediria o buscador de ler esse pedido.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/app/", "/admin/", "/api/"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
