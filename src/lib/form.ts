export function str(form: FormData, key: string): string {
  const v = form.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export function optStr(form: FormData, key: string): string | null {
  return str(form, key) || null;
}

export function sp(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

export function qs(params: Record<string, string | null | undefined>): string {
  const entries = Object.entries(params).filter((e): e is [string, string] => Boolean(e[1]));
  const s = new URLSearchParams(entries).toString();
  return s ? `?${s}` : "";
}

/** Limpa o termo de busca: tira curingas do ILIKE e caracteres especiais do filtro do PostgREST. */
export function searchTerm(raw: string): string {
  return raw.replace(/[\\%_(),."'*:]/g, " ").replace(/\s+/g, " ").trim();
}
