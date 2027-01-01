import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/url";

/** Páginas públicas que o Google pode mostrar na busca. Página pública nova entra aqui. */
const PAGES = ["/", "/termos", "/privacidade", "/contrato-de-dados"];

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map((path) => ({ url: new URL(path, SITE_URL).href }));
}
