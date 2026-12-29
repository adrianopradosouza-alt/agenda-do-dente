/** Odontograma: numeração FDI, pontos do dente e cálculo do estado atual a partir do histórico. */

export type Point = "V" | "L" | "M" | "D" | "O" | "R";
export type Treatment =
  | "restoration"
  | "sealant"
  | "veneer"
  | "crown"
  | "root_canal"
  | "scaling"
  | "implant"
  | "extraction"
  | "other";
export type MarkStatus = "done" | "todo" | "existing" | "cleared";

/** "points" vazio quer dizer dente inteiro. */
export type ToothMark = { tooth: number; points: Point[]; treatment: Treatment; status: MarkStatus };

/** Onde o tratamento é marcado: em pontos escolhidos, só na raiz ou no dente inteiro. */
export const TREATMENTS: Record<Treatment, { label: string; scope: "points" | "root" | "tooth" }> = {
  restoration: { label: "Restauração", scope: "points" },
  root_canal: { label: "Canal", scope: "root" },
  extraction: { label: "Extração", scope: "tooth" },
  crown: { label: "Coroa ou prótese", scope: "tooth" },
  implant: { label: "Implante", scope: "tooth" },
  scaling: { label: "Raspagem", scope: "points" },
  sealant: { label: "Selante", scope: "points" },
  veneer: { label: "Faceta", scope: "points" },
  other: { label: "Outro tratamento", scope: "points" },
};

export const STATUS_LABEL: Record<MarkStatus, string> = {
  done: "Tratado",
  todo: "A tratar",
  existing: "Já existia",
  cleared: "Retirado do plano",
};

export const POINTS: Point[] = ["O", "M", "D", "V", "L", "R"];
const CROWN: Point[] = ["O", "M", "D", "V", "L"];

/** Fileiras na ordem em que o dentista vê a boca: direita do paciente à esquerda da tela. */
const row = (a: number, b: number, n: number) => ({
  right: Array.from({ length: n }, (_, i) => a * 10 + n - i),
  left: Array.from({ length: n }, (_, i) => b * 10 + i + 1),
});
export const PERMANENT = { upper: row(1, 2, 8), lower: row(4, 3, 8) };
export const DECIDUOUS = { upper: row(5, 6, 5), lower: row(8, 7, 5) };

const quadrant = (t: number) => Math.floor(t / 10);
const position = (t: number) => t % 10;
export const isDeciduous = (t: number) => quadrant(t) >= 5;
export const isUpper = (t: number) => [1, 2, 5, 6].includes(quadrant(t));
/** Lado direito do paciente, desenhado à esquerda da tela. */
export const isRight = (t: number) => [1, 4, 5, 8].includes(quadrant(t));
export const isAnterior = (t: number) => position(t) <= 3;
export const isTooth = (t: unknown): t is number =>
  Number.isInteger(t) && /^([1-4][1-8]|[5-8][1-5])$/.test(String(t));

const NAMES = [
  "Incisivo central", "Incisivo lateral", "Canino", "Primeiro pré-molar", "Segundo pré-molar",
  "Primeiro molar", "Segundo molar", "Terceiro molar",
];
const BABY_NAMES = [
  "Incisivo central", "Incisivo lateral", "Canino", "Primeiro molar", "Segundo molar",
];

export function toothName(t: number): string {
  const name = (isDeciduous(t) ? BABY_NAMES : NAMES)[position(t) - 1];
  return `${name} ${isUpper(t) ? "superior" : "inferior"} ${isRight(t) ? "direito" : "esquerdo"}${isDeciduous(t) ? " de leite" : ""}`;
}

export function pointName(t: number, p: Point): string {
  if (p === "O") return isAnterior(t) ? "Incisal" : "Oclusal";
  if (p === "L") return isUpper(t) ? "Palatina" : "Lingual";
  return { V: "Vestibular", M: "Mesial", D: "Distal", R: "Raiz" }[p];
}

/** "Restauração (oclusal, mesial)" */
export function markText(m: ToothMark): string {
  const label = m.treatment === "extraction" && m.status === "existing" ? "Dente ausente" : TREATMENTS[m.treatment].label;
  const where = TREATMENTS[m.treatment].scope === "points" ? m.points.map((p) => pointName(m.tooth, p).toLowerCase()) : [];
  return where.length ? `${label} (${where.join(", ")})` : label;
}

/** "36: Restauração (oclusal), tratado; 18: Extração, a tratar" */
export function marksSummary(marks: ToothMark[]): string {
  return marks.map((m) => `${m.tooth}: ${markText(m)}, ${STATUS_LABEL[m.status].toLowerCase()}`).join("; ");
}

/** Pontos que cada tratamento ocupa, na forma em que a marcação é gravada. */
export function pointsFor(treatment: Treatment, chosen: Point[]): Point[] {
  const scope = TREATMENTS[treatment].scope;
  if (scope === "tooth") return [];
  if (scope === "root") return ["R"];
  return POINTS.filter((p) => chosen.includes(p));
}

/** Lê as marcações enviadas pelo navegador. Devolve null se algo estiver fora do formato. */
export function parseMarks(raw: string): ToothMark[] | null {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(data) || data.length > 300) return null;
  const marks: ToothMark[] = [];
  for (const m of data) {
    if (!m || typeof m !== "object") return null;
    const { tooth, points, treatment, status } = m as Record<string, unknown>;
    if (!isTooth(tooth) || !Array.isArray(points)) return null;
    if (typeof treatment !== "string" || !Object.hasOwn(TREATMENTS, treatment)) return null;
    if (typeof status !== "string" || !Object.hasOwn(STATUS_LABEL, status)) return null;
    const t = treatment as Treatment;
    const clean = pointsFor(t, points as Point[]);
    if (TREATMENTS[t].scope === "points" && clean.length === 0) return null;
    marks.push({ tooth, points: clean, treatment: t, status: status as MarkStatus });
  }
  return marks;
}

type Source = {
  id: string;
  entry_date: string;
  created_at: string;
  amends_id: string | null;
  teeth?: ToothMark[];
};

/**
 * Registros que valem hoje, do mais antigo ao mais novo. Quando um registro foi corrigido,
 * conta só a última correção, no lugar do original.
 */
export function effectiveEntries<T extends Source>(entries: T[]): T[] {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const rootOf = (e: T): T => {
    let cur = e;
    while (cur.amends_id && byId.has(cur.amends_id)) cur = byId.get(cur.amends_id)!;
    return cur;
  };
  const latest = new Map<string, { root: T; entry: T }>();
  for (const e of entries) {
    const root = rootOf(e);
    const known = latest.get(root.id);
    if (!known || e.created_at > known.entry.created_at) latest.set(root.id, { root, entry: e });
  }
  return [...latest.values()]
    .sort(
      (a, b) =>
        a.entry.entry_date.localeCompare(b.entry.entry_date) || a.root.created_at.localeCompare(b.root.created_at),
    )
    .map((x) => x.entry);
}

export type ToothState = {
  /** O que já foi tratado (ou já existia), por ponto. */
  now: Partial<Record<Point, "done" | "existing">>;
  /** Ausente por extração. */
  missing: boolean;
  implant: boolean;
  /** Pendências, uma por tratamento. */
  todo: ToothMark[];
};

const covered = (m: ToothMark): Point[] => (m.points.length ? m.points : m.treatment === "crown" ? CROWN : POINTS);

/** Estado atual de cada dente depois de aplicar as marcações em ordem. */
export function mouthState(marks: ToothMark[]): Record<number, ToothState> {
  const mouth: Record<number, ToothState> = {};
  for (const m of marks) {
    const s = (mouth[m.tooth] ??= { now: {}, missing: false, implant: false, todo: [] });
    const without = (treatment: Treatment, points: Point[]) =>
      s.todo
        .map((t) =>
          t.treatment === treatment && t.points.length ? { ...t, points: t.points.filter((p) => !points.includes(p)) } : t,
        )
        .filter((t) => (t.treatment === treatment ? TREATMENTS[t.treatment].scope !== "tooth" && t.points.length > 0 : true));

    if (m.status === "cleared") {
      s.todo = without(m.treatment, covered(m));
    } else if (m.status === "todo") {
      const same = s.todo.find((t) => t.treatment === m.treatment);
      s.todo = [
        ...s.todo.filter((t) => t !== same),
        { ...m, points: POINTS.filter((p) => m.points.includes(p) || same?.points.includes(p)) },
      ];
    } else if (m.treatment === "extraction") {
      s.now = {};
      s.missing = true;
      s.implant = false;
      // Um implante planejado continua no plano depois da extração.
      s.todo = s.todo.filter((t) => t.treatment === "implant");
    } else {
      if (m.treatment === "implant") {
        s.now = {};
        s.implant = true;
        s.missing = false;
        s.todo = s.todo.filter((t) => t.treatment === "crown");
      }
      for (const p of m.treatment === "implant" ? (["R"] as Point[]) : covered(m)) s.now[p] = m.status;
      s.todo = without(m.treatment, covered(m));
    }
  }
  return mouth;
}
