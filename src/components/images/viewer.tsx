"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { voidImage } from "@/app/app/pacientes/[id]/imagens/actions";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui";
import { IMAGE_KINDS, teethText, type GalleryImage } from "@/lib/images";
import { formatDateBR } from "@/lib/time";

const START = { zoom: 1, x: 0, y: 0, turn: 0, light: 100, contrast: 100, invert: false };
type View = typeof START;
const clampZoom = (z: number) => Math.min(8, Math.max(1, z));
const tool =
  "inline-flex min-h-10 items-center justify-center rounded-lg bg-white/10 px-3 text-sm font-medium text-white hover:bg-white/20 disabled:opacity-40 aria-pressed:bg-white aria-pressed:text-slate-900";

const title = (i: GalleryImage) => [formatDateBR(i.taken_on), IMAGE_KINDS[i.kind], teethText(i.teeth)].filter(Boolean).join(" · ");

/** Imagem em tela cheia, com ajustes só de visualização, e comparação de duas lado a lado. */
export function Viewer({
  images,
  startId,
  patientId,
  onClose,
}: {
  images: GalleryImage[];
  startId: string;
  patientId: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [current, setCurrent] = useState(startId);
  const [other, setOther] = useState<string | null>(null);
  const index = Math.max(0, images.findIndex((i) => i.id === current));
  const image = images[index];
  const comparable = images.filter((i) => !i.pdf);
  const compared = other ? images.find((i) => i.id === other) : undefined;

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
    // Com a tela cheia aberta, a página de trás não rola.
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  const go = (step: number) => {
    const next = images[index + step];
    if (next) setCurrent(next.id);
  };

  /** Compara com a mais antiga do mesmo dente ou do mesmo tipo: quase sempre é o "antes e depois". */
  function startCompare() {
    const rest = comparable.filter((i) => i.id !== image.id);
    const match = rest.filter((i) => i.teeth.some((t) => image.teeth.includes(t))).at(-1) ?? rest.filter((i) => i.kind === image.kind).at(-1);
    setOther((match ?? rest[0]).id);
  }

  const picker = (value: string, onChange: (id: string) => void, label: string) => (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="min-h-10 w-full rounded-lg border border-white/20 bg-slate-900 px-3 text-sm text-white"
    >
      {comparable.map((i) => (
        <option key={i.id} value={i.id}>
          {title(i)}
        </option>
      ))}
    </select>
  );

  return (
    <dialog
      ref={dialog}
      aria-label={title(image)}
      onCancel={(e) => {
        // O cancelamento da janela de confirmação não pode fechar a imagem.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => {
        if (compared || e.target instanceof HTMLInputElement) return;
        if (e.key === "ArrowLeft") go(-1);
        if (e.key === "ArrowRight") go(1);
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-slate-950 p-0 text-white"
    >
      <div className="flex h-full flex-col">
        <header className="flex flex-wrap items-center gap-2 border-b border-white/10 px-4 py-3">
          <div className="min-w-0 flex-1 basis-56">
            <h2 className="text-sm font-semibold">{compared ? "Comparar imagens" : title(image)}</h2>
            {compared ? null : (
              <p className="text-xs text-slate-400">
                {index + 1} de {images.length} · {image.dentist_name}, {image.dentist_cro}
              </p>
            )}
          </div>
          {compared ? (
            <button type="button" className={tool} onClick={() => setOther(null)}>
              Sair da comparação
            </button>
          ) : (
            <>
              <button type="button" className={tool} disabled={index === 0} onClick={() => go(-1)} aria-label="Imagem anterior">
                ‹
              </button>
              <button type="button" className={tool} disabled={index === images.length - 1} onClick={() => go(1)} aria-label="Próxima imagem">
                ›
              </button>
              {!image.pdf && comparable.length > 1 ? (
                <button type="button" className={tool} onClick={startCompare}>
                  Comparar
                </button>
              ) : null}
              <a href={`${image.href}?baixar=1`} className={tool}>
                Baixar
              </a>
            </>
          )}
          <button type="button" className={tool} onClick={onClose}>
            Fechar
          </button>
        </header>

        {compared ? (
          <div className="grid min-h-0 flex-1 grid-rows-2 gap-px bg-white/10 md:grid-cols-2 md:grid-rows-1">
            <section className="flex min-h-0 flex-col bg-slate-950">
              <div className="p-2">{picker(compared.id, setOther, "Primeira imagem")}</div>
              <Pane key={compared.id} image={compared} compact />
            </section>
            <section className="flex min-h-0 flex-col bg-slate-950">
              <div className="p-2">{picker(image.id, setCurrent, "Segunda imagem")}</div>
              <Pane key={image.id} image={image} compact />
            </section>
          </div>
        ) : image.pdf ? (
          <div className="grid flex-1 place-items-center p-6 text-center">
            <div className="space-y-4">
              <p className="text-slate-300">Este exame é um PDF.</p>
              <a href={image.href} target="_blank" rel="noopener noreferrer" className={tool}>
                Abrir o PDF em outra aba
              </a>
            </div>
          </div>
        ) : (
          <Pane key={image.id} image={image} />
        )}

        {!compared && (image.notes || image.canVoid || image.void_reason) ? (
          <footer className="max-h-[40dvh] space-y-2 overflow-y-auto border-t border-white/10 px-4 py-3 text-sm">
            {image.notes ? <p className="whitespace-pre-wrap break-words">{image.notes}</p> : null}
            {image.void_reason ? <p className="text-red-300">Retirada da galeria. Motivo: {image.void_reason}</p> : null}
            {image.canVoid ? (
              <details key={image.id}>
                <summary className="w-fit cursor-pointer text-xs text-slate-400 hover:text-white">Imagem errada? Retirar da galeria</summary>
                <div className="mt-2 max-w-md rounded-lg bg-white p-4 text-slate-900">
                  <ActionForm
                    action={async (form) => {
                      const result = await voidImage(form);
                      if (!result?.error) onClose();
                      return result;
                    }}
                    confirm={{
                      title: "Retirar esta imagem da galeria?",
                      message: "Ela continua guardada, com o motivo, em “Imagens retiradas”.",
                      danger: true,
                      details: [{ label: "Motivo", name: "reason" }],
                    }}
                    submitLabel="Retirar imagem"
                    className="space-y-3"
                  >
                    <input type="hidden" name="id" value={image.id} />
                    <input type="hidden" name="patient_id" value={patientId} />
                    <Field label="Motivo" name="reason" maxLength={500} required placeholder="Ex.: imagem de outro paciente" />
                  </ActionForm>
                </div>
              </details>
            ) : null}
          </footer>
        ) : null}
      </div>
    </dialog>
  );
}

/** Uma imagem com zoom, giro, negativo, brilho e contraste. Nada disso muda o arquivo guardado. */
function Pane({ image, compact = false }: { image: GalleryImage; compact?: boolean }) {
  const [view, setView] = useState<View>(START);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const area = useRef<HTMLDivElement>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const set = (part: Partial<View>) => setView((v) => ({ ...v, ...part }));
  const zoomBy = (factor: number) =>
    setView((v) => {
      const zoom = clampZoom(v.zoom * factor);
      const k = zoom / v.zoom;
      return zoom === 1 ? { ...v, zoom, x: 0, y: 0 } : { ...v, zoom, x: v.x * k, y: v.y * k };
    });

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    // Fora do React porque o preventDefault da roda só vale num ouvinte não passivo.
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomBy(Math.exp(-e.deltaY * 0.002));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  function move(e: ReactPointerEvent) {
    const before = fingers.current.get(e.pointerId);
    if (!before) return;
    const now = { x: e.clientX, y: e.clientY };
    const second = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
    fingers.current.set(e.pointerId, now);
    if (second) {
      const gap = (p: { x: number; y: number }) => Math.hypot(p.x - second.x, p.y - second.y) || 1;
      zoomBy(gap(now) / gap(before));
    } else {
      setView((v) => (v.zoom > 1 ? { ...v, x: v.x + now.x - before.x, y: v.y + now.y - before.y } : v));
    }
  }
  const lift = (e: ReactPointerEvent) => fingers.current.delete(e.pointerId);

  const slider = (label: string, key: "light" | "contrast") => (
    <label className="flex items-center gap-2 text-xs text-slate-300">
      {label}
      <input type="range" min={40} max={250} value={view[key]} onChange={(e) => set({ [key]: Number(e.target.value) })} className="w-24 accent-white sm:w-32" />
    </label>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        ref={area}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }}
        onPointerMove={move}
        onPointerUp={lift}
        onPointerCancel={lift}
        onDoubleClick={() => (view.zoom > 1 ? set({ zoom: 1, x: 0, y: 0 }) : zoomBy(2.5))}
        className={`relative min-h-0 flex-1 touch-none overflow-hidden ${view.zoom > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in"}`}
      >
        {state === "ready" ? null : (
          <p role="status" className="absolute inset-0 grid place-items-center p-4 text-center text-sm text-slate-400">
            {state === "loading" ? "Abrindo a imagem..." : "Não foi possível abrir a imagem. Recarregue a página e tente de novo."}
          </p>
        )}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          // Se a imagem carregar antes de a página ficar pronta, o onLoad não dispara: confere aqui.
          ref={(el) => {
            if (el?.complete && el.naturalWidth) setState("ready");
          }}
          src={image.href}
          alt={title(image)}
          draggable={false}
          onLoad={() => setState("ready")}
          onError={() => setState("failed")}
          style={{
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom}) rotate(${view.turn}deg)`,
            filter: `${view.invert ? "invert(1) " : ""}brightness(${view.light}%) contrast(${view.contrast}%)`,
          }}
          className={`absolute inset-0 h-full w-full select-none object-contain ${state === "ready" ? "" : "invisible"}`}
        />
      </div>
      {/* No celular, a comparação fica sem os botões para sobrar espaço: o zoom é com os dedos. */}
      <div className={`flex-wrap items-center justify-center gap-2 px-3 py-2 ${compact ? "hidden md:flex" : "flex"}`}>
        <button type="button" className={tool} onClick={() => zoomBy(1 / 1.4)} disabled={view.zoom === 1} aria-label="Diminuir">
          −
        </button>
        <span className="w-12 text-center text-xs tabular-nums text-slate-300">{Math.round(view.zoom * 100)}%</span>
        <button type="button" className={tool} onClick={() => zoomBy(1.4)} disabled={view.zoom === 8} aria-label="Aumentar">
          +
        </button>
        <button type="button" className={tool} onClick={() => set({ turn: view.turn + 90 })}>
          Girar
        </button>
        <button type="button" className={tool} aria-pressed={view.invert} onClick={() => set({ invert: !view.invert })}>
          Negativo
        </button>
        <span className={`gap-3 ${compact ? "hidden lg:flex" : "flex"}`}>
          {slider("Brilho", "light")}
          {slider("Contraste", "contrast")}
        </span>
        <button type="button" className={tool} onClick={() => setView(START)}>
          Restaurar
        </button>
      </div>
    </div>
  );
}
