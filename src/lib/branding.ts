import { env } from "@/lib/env";

export const DEFAULT_BRAND = "#0f766e";

export const BRAND_PRESETS = ["#0f766e", "#0369a1", "#1d4ed8", "#6d28d9", "#be185d", "#b91c1c", "#c2410c", "#334155"];

export const TIMEZONES: { id: string; label: string }[] = [
  { id: "America/Sao_Paulo", label: "Brasília (SP, RJ, MG, Sul, GO, DF...)" },
  { id: "America/Bahia", label: "Bahia" },
  { id: "America/Fortaleza", label: "Ceará, RN, PB, PI, MA" },
  { id: "America/Recife", label: "Pernambuco" },
  { id: "America/Maceio", label: "Alagoas e Sergipe" },
  { id: "America/Belem", label: "Pará e Amapá" },
  { id: "America/Araguaina", label: "Tocantins" },
  { id: "America/Manaus", label: "Amazonas (UTC-4)" },
  { id: "America/Cuiaba", label: "Mato Grosso (UTC-4)" },
  { id: "America/Campo_Grande", label: "Mato Grosso do Sul (UTC-4)" },
  { id: "America/Porto_Velho", label: "Rondônia (UTC-4)" },
  { id: "America/Boa_Vista", label: "Roraima (UTC-4)" },
  { id: "America/Rio_Branco", label: "Acre (UTC-5)" },
  { id: "America/Noronha", label: "Fernando de Noronha (UTC-2)" },
];

export const DEFAULT_REMINDER =
  "Olá, {paciente}! Lembrando da sua consulta em {consultorio} no dia {data} às {hora} com {dentista}. Podemos confirmar?";

export const REMINDER_PLACEHOLDERS = ["{paciente}", "{data}", "{hora}", "{dentista}", "{consultorio}", "{endereco}"];

export function fillReminder(template: string | null | undefined, values: Record<string, string>): string {
  return (template || DEFAULT_REMINDER).replace(/\{(\w+)\}/g, (m, key: string) => values[key] ?? m);
}

export function isHexColor(v: unknown): v is string {
  return typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);
}

export function logoUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return `${env.supabaseUrl}/storage/v1/object/public/logos/${path}`;
}
