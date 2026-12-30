"use client";

import { useState } from "react";
import { Viewer } from "@/components/images/viewer";
import { IMAGE_KINDS, teethText, type GalleryImage, type ImageKind } from "@/lib/images";
import { formatDateBR } from "@/lib/time";

const select =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";

/** Miniaturas, da mais nova à mais antiga. "limit" mostra só as mais novas (resumo na ficha). */
export function Gallery({
  images,
  patientId,
  filters = false,
  limit,
}: {
  images: GalleryImage[];
  patientId: string;
  filters?: boolean;
  limit?: number;
}) {
  const [kind, setKind] = useState<ImageKind | "">("");
  const [tooth, setTooth] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  if (images.length === 0) return <p className="text-sm text-slate-500">Nenhuma imagem ainda.</p>;

  const kinds = (Object.keys(IMAGE_KINDS) as ImageKind[]).filter((k) => images.some((i) => i.kind === k));
  const teeth = [...new Set(images.flatMap((i) => i.teeth))].sort((a, b) => a - b);
  const found = images.filter((i) => (!kind || i.kind === kind) && (!tooth || i.teeth.includes(Number(tooth))));
  const shown = limit ? found.slice(0, limit) : found;

  return (
    <div className="space-y-5">
      {filters && images.length > 1 ? (
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Filtrar por tipo" value={kind} onChange={(e) => setKind(e.target.value as ImageKind | "")} className={select}>
            <option value="">Todos os tipos</option>
            {kinds.map((k) => (
              <option key={k} value={k}>
                {IMAGE_KINDS[k]}
              </option>
            ))}
          </select>
          {teeth.length ? (
            <select aria-label="Filtrar por dente" value={tooth} onChange={(e) => setTooth(e.target.value)} className={select}>
              <option value="">Todos os dentes</option>
              {teeth.map((t) => (
                <option key={t} value={t}>
                  Dente {t}
                </option>
              ))}
            </select>
          ) : null}
        </div>
      ) : null}
      {found.length === 0 ? <p className="text-sm text-slate-500">Nenhuma imagem com esse filtro.</p> : null}
      <ul className={`grid grid-cols-2 gap-3 sm:grid-cols-3 ${limit ? "lg:grid-cols-6" : "lg:grid-cols-4"}`}>
        {shown.map((i, n) => (
          // A primeira de cada dia recebe o endereço usado pela ficha histórica.
          <li key={i.id} id={filters && shown[n - 1]?.taken_on !== i.taken_on ? `dia-${i.taken_on}` : undefined} className="scroll-mt-6">
            <Thumb image={i} onOpen={() => setOpen(i.id)} />
          </li>
        ))}
      </ul>
      {/* Se a imagem aberta sair da lista (foi retirada), a tela cheia fecha junto. */}
      {open && found.some((i) => i.id === open) ? <Viewer images={found} startId={open} patientId={patientId} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}

function Thumb({ image, onOpen }: { image: GalleryImage; onOpen: () => void }) {
  const detail = [formatDateBR(image.taken_on), teethText(image.teeth)].filter(Boolean).join(" · ");
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex h-full w-full flex-col overflow-hidden rounded-lg border border-slate-200 text-left transition hover:border-brand focus-visible:ring-2 focus-visible:ring-brand"
    >
      {image.thumb ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image.thumb} alt="" loading="lazy" className="aspect-[4/3] w-full bg-slate-900 object-cover" />
      ) : (
        <span className="grid aspect-[4/3] w-full place-items-center bg-slate-100 text-lg font-bold text-slate-500">
          {image.pdf ? "PDF" : "Imagem"}
        </span>
      )}
      <span className="block p-2.5 text-xs">
        <span className="block font-medium text-slate-900">{IMAGE_KINDS[image.kind]}</span>
        <span className="block text-slate-500">{detail}</span>
        {image.void_reason ? <span className="block text-red-700">Retirada: {image.void_reason}</span> : null}
      </span>
    </button>
  );
}
