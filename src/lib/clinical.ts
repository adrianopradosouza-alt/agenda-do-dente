/** Prontuário, receitas e atestados: tipos e textos usados nas telas e na impressão. */

import type { ToothMark } from "@/lib/odontogram";

export type Anamnesis = {
  id: string;
  dentist_name: string;
  dentist_cro: string;
  chief_complaint: string | null;
  allergies: string | null;
  medications: string | null;
  conditions: string[];
  notes: string | null;
  created_at: string;
};

export type EntryKind = "evolution" | "exam" | "plan" | "complication";

export const ENTRY_KINDS: Record<EntryKind, string> = {
  evolution: "Atendimento / evolução",
  exam: "Exame e diagnóstico",
  plan: "Plano de tratamento",
  complication: "Intercorrência",
};

export type Entry = {
  id: string;
  dentist_name: string;
  dentist_cro: string;
  kind: EntryKind;
  entry_date: string;
  tooth: string | null;
  /** Marcações do odontograma. Ausente enquanto o SQL do odontograma não foi rodado. */
  teeth?: ToothMark[];
  appointment_id: string | null;
  procedure: string | null;
  description: string;
  amends_id: string | null;
  amend_reason: string | null;
  created_at: string;
};

export type DocumentKind = "prescription" | "antimicrobial" | "leave" | "attendance" | "companion";

export const DOCUMENT_KINDS: Record<DocumentKind, string> = {
  prescription: "Receita",
  antimicrobial: "Receita de antimicrobiano",
  leave: "Atestado de afastamento",
  attendance: "Declaração de comparecimento",
  companion: "Declaração de acompanhante",
};

export type PrescriptionItem = {
  name: string;
  quantity: string;
  directions: string;
  use: "interno" | "externo";
};

export type PrescriptionContent = { items: PrescriptionItem[]; notes?: string | null };

export type CertificateContent = {
  date: string;
  start?: string | null;
  end?: string | null;
  days?: number | null;
  purpose?: string | null;
  companion?: string | null;
  notes?: string | null;
  cid?: string | null;
  cid_authorized?: boolean;
};

export type ClinicalDocument = {
  id: string;
  patient_id: string;
  dentist_id: string | null;
  dentist_name: string;
  dentist_cro: string;
  kind: DocumentKind;
  content: PrescriptionContent | CertificateContent;
  snapshot: {
    patient: {
      full_name: string;
      cpf: string | null;
      birth_date: string | null;
      sex: "F" | "M" | null;
      address: string | null;
    };
    clinic: { name: string; phone: string | null; address: string | null };
  };
  cancelled_at: string | null;
  cancel_reason: string | null;
  created_at: string;
};

export const MAX_ITEMS = 15;
export const MAX_LEAVE_DAYS = 365;

export const CONDITIONS = [
  "Hipertensão",
  "Diabetes",
  "Problema cardíaco / marca-passo",
  "Distúrbio de coagulação ou uso de anticoagulante",
  "Asma ou problema respiratório",
  "Epilepsia / convulsões",
  "Hepatite",
  "HIV",
  "Doença renal",
  "Câncer, quimioterapia ou radioterapia",
  "Osteoporose / uso de bisfosfonatos",
  "Reação anterior a anestesia",
  "Gestante",
  "Amamentando",
  "Fumante",
];

export const SEX_LABELS = { F: "Feminino", M: "Masculino" } as const;

export const UFS = [
  "AC", "AL", "AM", "AP", "BA", "CE", "DF", "ES", "GO", "MA", "MG", "MS", "MT", "PA",
  "PB", "PE", "PI", "PR", "RJ", "RN", "RO", "RR", "RS", "SC", "SE", "SP", "TO",
];

export function isPrescription(kind: DocumentKind): kind is "prescription" | "antimicrobial" {
  return kind === "prescription" || kind === "antimicrobial";
}

/** Idade em anos completos na data de referência ("YYYY-MM-DD"). */
export function ageOn(birth: string, on: string): number {
  const years = Number(on.slice(0, 4)) - Number(birth.slice(0, 4));
  return on.slice(5) < birth.slice(5) ? years - 1 : years;
}

/** Valida o CPF pelos dígitos verificadores. Recebe só números. */
export function isCpf(d: string): boolean {
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
  const check = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    return ((sum * 10) % 11) % 10;
  };
  return check(9) === Number(d[9]) && check(10) === Number(d[10]);
}

export function formatCpf(d: string | null | undefined): string {
  return d ? d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4") : "";
}

const UNITS = [
  "", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze",
  "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove",
];
const TENS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const HUNDREDS = ["", "cento", "duzentos", "trezentos"];

/** Número por extenso, de 1 a 399 (dias de afastamento). */
export function inWords(n: number): string {
  if (n === 100) return "cem";
  if (n > 100) return [HUNDREDS[Math.floor(n / 100)], inWords(n % 100)].filter(Boolean).join(" e ");
  if (n < 20) return UNITS[n];
  return [TENS[Math.floor(n / 10)], UNITS[n % 10]].filter(Boolean).join(" e ");
}
