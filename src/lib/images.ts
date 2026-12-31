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
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
export const MAX_FILES = 10;
export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";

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
