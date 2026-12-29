import { DECIDUOUS, PERMANENT, isRight, isUpper, type Point, type ToothState } from "@/lib/odontogram";

export type Paint = "done" | "existing" | "todo";

/** Cores e texturas: a pendência é listrada, para não depender só da cor (nem de impressora colorida). */
const FILL: Record<Paint, string> = { done: "#2563eb", existing: "#94a3b8", todo: "url(#odonto-todo)" };

/** Definição das listras. Precisa aparecer uma vez na página, antes dos dentes. */
export function OdontogramDefs() {
  return (
    <svg width="0" height="0" aria-hidden className="absolute">
      <defs>
        <pattern id="odonto-todo" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="5" height="5" fill="#fee2e2" />
          <rect width="2.6" height="5" fill="#dc2626" />
        </pattern>
      </defs>
    </svg>
  );
}

export type ToothLook = {
  paint: Partial<Record<Point, Paint>>;
  cross?: "done" | "todo";
  implant?: Paint;
  crown?: boolean;
};

/** Aparência do dente a partir do estado: a pendência aparece por cima do que já foi feito. */
export function lookOf(state: ToothState | undefined): ToothLook {
  if (!state) return { paint: {} };
  const look: ToothLook = { paint: { ...state.now } };
  if (state.implant) look.implant = state.now.R ?? "done";
  if (state.missing && !state.now.O) look.cross = "done";
  for (const t of state.todo) {
    if (t.treatment === "extraction") look.cross = "todo";
    else if (t.treatment === "implant") look.implant = "todo";
    else for (const p of t.points.length ? t.points : (["O", "M", "D", "V", "L"] as Point[])) look.paint[p] = "todo";
  }
  return look;
}

/** Um dente: a coroa vista de cima, dividida em cinco faces, e a raiz para fora da boca. */
export function Tooth({
  tooth,
  look,
  onPoint,
  className,
}: {
  tooth: number;
  look: ToothLook;
  onPoint?: (p: Point) => void;
  className?: string;
}) {
  const upper = isUpper(tooth);
  const y = upper ? 18 : 2;
  const [x0, x1, i0, i1] = [2, 38, 12, 28];
  const [y0, y1, j0, j1] = [y, y + 36, y + 10, y + 26];
  const top = `${x0},${y0} ${x1},${y0} ${i1},${j0} ${i0},${j0}`;
  const bottom = `${x0},${y1} ${x1},${y1} ${i1},${j1} ${i0},${j1}`;
  const left = `${x0},${y0} ${i0},${j0} ${i0},${j1} ${x0},${y1}`;
  const right = `${x1},${y0} ${i1},${j0} ${i1},${j1} ${x1},${y1}`;
  const center = `${i0},${j0} ${i1},${j0} ${i1},${j1} ${i0},${j1}`;
  const root = upper ? "9,16 31,16 25,2 15,2" : "9,40 31,40 25,54 15,54";
  // Vestibular fica para fora da boca e mesial para o meio do arco.
  const shapes: [Point, string][] = [
    ["R", root],
    ["V", upper ? top : bottom],
    ["L", upper ? bottom : top],
    ["M", isRight(tooth) ? right : left],
    ["D", isRight(tooth) ? left : right],
    ["O", center],
  ];
  const gone = look.cross === "done";
  const rootLines = upper ? [5, 9, 13] : [43, 47, 51];
  return (
    <svg viewBox="0 0 40 56" className={className} aria-hidden>
      <g opacity={gone ? 0.35 : 1} strokeLinejoin="round">
        {shapes.map(([p, points]) => {
          const paint = p === "R" && look.implant ? undefined : look.paint[p];
          return (
            <polygon
              key={p}
              points={points}
              fill={paint ? FILL[paint] : "#fff"}
              stroke="#64748b"
              strokeWidth="1"
              onClick={onPoint ? () => onPoint(p) : undefined}
              className={onPoint ? "cursor-pointer hover:stroke-slate-900 hover:stroke-2" : undefined}
            />
          );
        })}
      </g>
      {look.implant ? (
        <g
          stroke={look.implant === "todo" ? "#dc2626" : look.implant === "existing" ? "#64748b" : "#2563eb"}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeDasharray={look.implant === "todo" ? "3 3" : undefined}
          className="pointer-events-none"
        >
          <line x1="20" x2="20" y1={rootLines[0] - 2} y2={rootLines[2] + 2} />
          {rootLines.map((l) => (
            <line key={l} x1="14" x2="26" y1={l} y2={l} />
          ))}
        </g>
      ) : null}
      {look.cross ? (
        <g
          stroke={gone ? "#334155" : "#dc2626"}
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={gone ? undefined : "5 5"}
          className="pointer-events-none"
        >
          <line x1="5" y1={y0 + 3} x2="35" y2={y1 - 3} />
          <line x1="35" y1={y0 + 3} x2="5" y2={y1 - 3} />
        </g>
      ) : null}
    </svg>
  );
}

/** As duas arcadas. No celular, cada arcada vira duas fileiras, para o dedo acertar o dente. */
export function Arches({
  deciduous,
  children,
  print = false,
}: {
  deciduous: boolean;
  children: (tooth: number) => React.ReactNode;
  print?: boolean;
}) {
  const set = deciduous ? DECIDUOUS : PERMANENT;
  const cols = deciduous ? "grid-cols-5" : "grid-cols-8";
  const wrap = print ? "flex-row" : "flex-col md:flex-row";
  return (
    <div className={`mx-auto space-y-3 ${deciduous ? "max-w-lg" : "max-w-4xl"}`}>
      {(["upper", "lower"] as const).map((arch) => (
        <div key={arch} className={`flex gap-2 ${wrap}`}>
          {(["right", "left"] as const).map((side) => (
            <div key={side} className="flex-1">
              {print ? null : (
                <p className="mb-1 text-xs text-slate-500 md:hidden">
                  {arch === "upper" ? "Superior" : "Inferior"} {side === "right" ? "direito" : "esquerdo"}
                </p>
              )}
              <div
                className={`grid gap-0.5 ${cols} ${side === "left" ? `md:border-l md:border-slate-300 md:pl-2` : ""}`}
              >
                {set[arch][side].map((t) => (
                  <div key={t}>{children(t)}</div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function Legend() {
  const items: [string, React.ReactNode][] = [
    ["Tratado", <rect key="a" width="14" height="14" rx="2" fill={FILL.done} />],
    ["A tratar", <rect key="b" width="14" height="14" rx="2" fill={FILL.todo} />],
    ["Já existia", <rect key="c" width="14" height="14" rx="2" fill={FILL.existing} />],
    [
      "Ausente",
      <path key="d" d="M2 2 12 12M12 2 2 12" stroke="#334155" strokeWidth="2.5" strokeLinecap="round" />,
    ],
    [
      "Implante",
      <path key="e" d="M7 1v12M3 3h8M3 7h8M3 11h8" stroke="#2563eb" strokeWidth="2" strokeLinecap="round" />,
    ],
  ];
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
      {items.map(([label, shape]) => (
        <li key={label} className="flex items-center gap-1.5">
          <svg width="14" height="14" aria-hidden>
            {shape}
          </svg>
          {label}
        </li>
      ))}
    </ul>
  );
}
