/** Aceita só caminhos internos, para evitar redirecionamento aberto. */
export function safeNext(value: FormDataEntryValue | string | null | undefined, fallback = "/app"): string {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/")) return fallback;
  // Lido como o navegador lê: ele ignora tabulações e quebras de linha e troca "\" por "/",
  // então "/<tab>/site.com" também sairia do sistema.
  const base = "http://interno";
  try {
    const url = new URL(value, base);
    if (url.origin !== base || url.pathname.startsWith("//")) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}
