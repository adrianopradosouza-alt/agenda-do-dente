/** Aceita só caminhos internos, para evitar redirecionamento aberto. */
export function safeNext(value: FormDataEntryValue | string | null | undefined, fallback = "/app"): string {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  return value;
}
