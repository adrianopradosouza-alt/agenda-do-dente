/** Imagens e exames do paciente: tipos e textos usados nas telas. */

export const IMAGE_KINDS = {
  periapical: "Radiografia periapical",
  bitewing: "Radiografia interproximal",
  panoramic: "Radiografia panorâmica",
  cephalometric: "Telerradiografia",
  tomography: "Tomografia (imagem ou laudo)",
  intraoral: "Foto da boca",
  extraoral: "Foto do rosto",
  other: "Outro exame",
} as const;
export type ImageKind = keyof typeof IMAGE_KINDS;

/** Fotos comuns são reduzidas no envio. Radiografias e exames vão como estão, sem perder qualidade. */
export const isPhoto = (kind: ImageKind) => kind === "intraoral" || kind === "extraoral";

export const EXAMS_BUCKET = "exames";
const MB = 1024 * 1024;
/** Tamanho máximo do que é guardado. O bucket no Supabase recusa o que passar disso. */
export const MAX_IMAGE_BYTES = 5 * MB;
/** Fotos podem chegar maiores, porque são reduzidas antes de sair do aparelho. */
export const MAX_PHOTO_INPUT_BYTES = 20 * MB;
/** Tamanho que a foto reduzida procura não passar. */
export const PHOTO_TARGET_BYTES = 500 * 1024;
/** A partir daqui o consultório é avisado de que o espaço está acabando. */
export const STORAGE_WARN = 0.8;
export const MAX_FILES = 10;
export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";

/** Espaço das imagens do consultório, em bytes. */
export type StorageUsage = { used: number; max: number };

/** 1610612736 vira "1,5 GB". Arredonda para baixo: nunca mostra o total cheio antes de encher. */
export function sizeText(bytes: number): string {
  if (bytes < MB) return `${Math.floor(bytes / 1024)} KB`;
  const [value, unit] = bytes >= 1024 * MB ? [bytes / (1024 * MB), "GB"] : [bytes / MB, "MB"];
  return `${(Math.floor(value * 10) / 10).toLocaleString("pt-BR")} ${unit}`;
}

/** Como está no banco. */
export type ImageRow = {
  id: string;
  kind: ImageKind;
  taken_on: string;
  teeth: number[];
  notes: string | null;
  path: string;
  thumb_path: string | null;
  mime: string;
  bytes: number;
  dentist_id: string | null;
  dentist_name: string;
  dentist_cro: string;
  voided_at: string | null;
  void_reason: string | null;
  created_at: string;
};

/** Pronta para a galeria: sem o caminho do arquivo, com a miniatura já liberada por tempo limitado. */
export type GalleryImage = Omit<ImageRow, "path" | "thumb_path" | "created_at" | "bytes" | "mime"> & {
  pdf: boolean;
  thumb: string | null;
  /** Endereço interno: confere a permissão a cada abertura. */
  href: string;
  canVoid: boolean;
};

export const teethText = (teeth: number[]) =>
  teeth.length === 0 ? "" : `${teeth.length === 1 ? "dente" : "dentes"} ${teeth.join(", ")}`;

/** "36, 37" vira [36, 37]. Devolve null se houver algo que não seja um dente (numeração FDI). */
export function parseTeeth(raw: string): number[] | null {
  const parts = raw.split(/[\s,;e]+/).filter(Boolean);
  if (parts.length > 52 || parts.some((p) => !/^([1-4][1-8]|[5-8][1-5])$/.test(p))) return null;
  return [...new Set(parts.map(Number))].sort((a, b) => a - b);
}
