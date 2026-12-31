"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { saveImages } from "@/app/app/pacientes/[id]/imagens/actions";
import { DentistPicker, Textarea } from "@/components/clinical";
import { requestFor, useConfirm } from "@/components/confirm";
import { Alert, Button, Field, Select } from "@/components/ui";
import type { OwnDentist } from "@/lib/clinical-access";
import {
  EXAMS_BUCKET,
  IMAGE_ACCEPT,
  IMAGE_KINDS,
  MAX_FILES,
  MAX_IMAGE_BYTES,
  MAX_PHOTO_INPUT_BYTES,
  PHOTO_TARGET_BYTES,
  isPhoto,
  parseTeeth,
  sizeText,
  type ImageKind,
  type StorageUsage,
} from "@/lib/images";
import { createClient } from "@/lib/supabase/client";

/** Lado e qualidade, do melhor ao menor: fica o primeiro que couber no tamanho desejado da foto. */
const PHOTO_STEPS = [
  [2560, 0.85],
  [2560, 0.75],
  [2048, 0.78],
  [2048, 0.68],
  [1600, 0.72],
  [1600, 0.6],
] as const;
const THUMB_SIDE = 480;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

type Picked = { key: string; file: File; preview: string | null };

/** Envia os arquivos direto do navegador para a área privada do Supabase e depois registra na ficha. */
export function ImageUploader({
  clinicId,
  patientId,
  patientName,
  dentists,
  today,
}: {
  clinicId: string;
  patientId: string;
  patientName: string;
  dentists: OwnDentist[];
  today: string;
}) {
  const ask = useConfirm();
  const router = useRouter();
  const gallery = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const previews = useRef(new Set<string>());
  const [picked, setPicked] = useState<Picked[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  function add(files: File[]) {
    setError(null);
    const good: Picked[] = [];
    for (const file of files) {
      if (!EXT[file.type]) {
        setError(
          /\.dcm$/i.test(file.name)
            ? `“${file.name}” é um arquivo DICOM. No programa do exame, exporte em JPG ou PDF e envie aqui.`
            : `“${file.name}” não pode ser enviado. Use JPG, PNG, WEBP ou PDF.`,
        );
      } else if (file.type === "application/pdf" && file.size > MAX_IMAGE_BYTES) {
        setError(`“${file.name}” passa de 5 MB. Exporte uma versão menor do PDF.`);
      } else if (file.size > MAX_PHOTO_INPUT_BYTES) {
        setError(`“${file.name}” passa de 20 MB. Exporte uma versão menor.`);
      } else {
        const preview = file.type === "application/pdf" ? null : URL.createObjectURL(file);
        if (preview) previews.current.add(preview);
        good.push({ key: crypto.randomUUID(), file, preview });
      }
    }
    if (picked.length + good.length > MAX_FILES) setError(`Envie até ${MAX_FILES} arquivos por vez.`);
    setPicked([...picked, ...good].slice(0, MAX_FILES));
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const text = (name: string) => String(data.get(name) ?? "");
    const kind = text("kind") as ImageKind;
    if (picked.length === 0) return setError("Escolha pelo menos uma imagem.");
    if (!parseTeeth(text("teeth"))) return setError("Confira os dentes. Use a numeração de sempre, como 36, 37.");
    // Só dá para saber aqui: a foto grande é reduzida, mas a radiografia vai como está.
    const heavy = isPhoto(kind) ? undefined : picked.find((p) => p.file.size > MAX_IMAGE_BYTES);
    if (heavy) {
      return setError(
        `“${heavy.file.name}” passa de 5 MB. Exporte em JPG no programa do exame. Se for uma foto da boca ou do rosto, escolha esse tipo e o sistema reduz sozinho.`,
      );
    }
    const label = picked.length === 1 ? "Salvar 1 arquivo" : `Salvar ${picked.length} arquivos`;
    const request = requestFor(
      form,
      {
        title: `${label} na ficha de ${patientName}?`,
        message: "Depois de salva, a imagem não pode ser apagada, só retirada da galeria com um motivo.",
        details: [
          { label: "Tipo", name: "kind" },
          { label: "Data", name: "taken_on" },
          { label: "Dentes", name: "teeth" },
        ],
      },
      "Salvar na ficha",
    );
    if (!(await ask(request))) return;

    setError(null);
    const supabase = createClient();
    const store = supabase.storage.from(EXAMS_BUCKET);
    const sent: string[] = [];
    const files: { path: string; thumb: string | null }[] = [];
    try {
      setStatus("Preparando...");
      const ready: { body: Blob; mini: Blob | null }[] = [];
      for (const p of picked) {
        if (!p.preview) {
          ready.push({ body: p.file, mini: null });
          continue;
        }
        const img = await load(p.preview);
        ready.push({ body: isPhoto(kind) ? await shrinkPhoto(img) : p.file, mini: await resize(img, THUMB_SIDE, 0.8) });
      }
      // Confere o espaço antes de enviar. Quem garante o limite é o banco.
      const { data: space } = await supabase.rpc("exam_storage_usage", { p_clinic: clinicId }).maybeSingle<StorageUsage>();
      const total = ready.reduce((sum, r) => sum + r.body.size + (r.mini?.size ?? 0), 0);
      if (space && space.used + total > space.max) {
        setError(
          `Este envio tem ${sizeText(total)}, e o consultório só tem ${sizeText(Math.max(0, space.max - space.used))} livres para imagens. Nada foi enviado.`,
        );
        setStatus(null);
        return;
      }
      for (const [i, { body, mini }] of ready.entries()) {
        setStatus(ready.length === 1 ? "Enviando..." : `Enviando ${i + 1} de ${ready.length}...`);
        const base = `${clinicId}/${patientId}/${crypto.randomUUID()}`;
        const upload = async (path: string, blob: Blob) => {
          const { error: failed } = await store.upload(path, blob, { contentType: blob.type, cacheControl: "3600", upsert: false });
          if (failed) throw failed;
          sent.push(path);
          return path;
        };
        files.push({
          path: await upload(`${base}.${EXT[body.type]}`, body),
          thumb: mini ? await upload(`${base}-mini.jpg`, mini) : null,
        });
      }
      setStatus("Salvando na ficha...");
      const result = await saveImages({
        patientId,
        dentistId: text("dentist_id"),
        kind,
        takenOn: text("taken_on"),
        teeth: text("teeth"),
        notes: text("notes"),
        files,
      });
      if (result?.error) {
        await store.remove(sent);
        setError(result.error);
        setStatus(null);
        return;
      }
      // O botão segue travado até a página trazer a galeria nova, que também limpa este formulário.
      router.replace(`/app/pacientes/${patientId}/imagens?ok=imagens`);
    } catch (err) {
      console.error(err);
      // Só sai o que não chegou a ser registrado: o banco não deixa apagar arquivo que está na ficha.
      if (sent.length) await store.remove(sent).catch(() => undefined);
      setError("Não foi possível enviar. Verifique sua conexão e tente de novo. As imagens escolhidas continuam aqui.");
      setStatus(null);
    }
  }

  const input = (ref: typeof gallery, extra: object) => (
    <input
      ref={ref}
      type="file"
      className="hidden"
      aria-hidden
      tabIndex={-1}
      {...extra}
      onChange={(e) => {
        add([...(e.target.files ?? [])]);
        e.target.value = "";
      }}
    />
  );

  return (
    <form onSubmit={submit} className="space-y-4" aria-busy={status !== null}>
      {input(gallery, { accept: IMAGE_ACCEPT, multiple: true, "data-testid": "arquivos" })}
      {input(camera, { accept: "image/jpeg", capture: "environment" })}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (status === null) add([...e.dataTransfer.files]);
        }}
        className={`rounded-lg border-2 border-dashed p-5 text-center ${over ? "border-brand bg-brand-soft" : "border-slate-300"}`}
      >
        <div className="flex flex-wrap justify-center gap-2">
          <Button type="button" variant="secondary" disabled={status !== null} onClick={() => gallery.current?.click()}>
            Escolher arquivos
          </Button>
          <Button type="button" variant="secondary" className="sm:hidden" disabled={status !== null} onClick={() => camera.current?.click()}>
            Tirar foto
          </Button>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          <span className="hidden sm:inline">Ou arraste para cá. </span>JPG, PNG, WEBP ou PDF, até 5 MB cada. Fotos da boca e do rosto podem ser maiores: o sistema reduz sozinho.
        </p>
      </div>
      {picked.length ? (
        <ul className="flex flex-wrap gap-3">
          {picked.map((p) => (
            <li key={p.key} className="w-24 text-xs">
              {p.preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.preview} alt="" className="h-20 w-24 rounded-lg bg-slate-900 object-cover" />
              ) : (
                <span className="grid h-20 w-24 place-items-center rounded-lg bg-slate-100 font-bold text-slate-600">PDF</span>
              )}
              <span className="mt-1 block truncate text-slate-600" title={p.file.name}>
                {p.file.name}
              </span>
              <button
                type="button"
                disabled={status !== null}
                aria-label={`Tirar ${p.file.name} do envio`}
                onClick={() => setPicked(picked.filter((x) => x !== p))}
                className="py-1 font-medium text-red-700 hover:underline"
              >
                Remover
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <DentistPicker dentists={dentists} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Select label="Tipo" name="kind" defaultValue="periapical">
          {Object.entries(IMAGE_KINDS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </Select>
        <Field label="Data do exame" name="taken_on" type="date" max={today} defaultValue={today} required />
        <Field label="Dentes (opcional)" name="teeth" maxLength={200} placeholder="Ex.: 36, 37" autoComplete="off" />
      </div>
      <Textarea
        label="O que a imagem mostra (opcional)"
        name="notes"
        rows={2}
        maxLength={2000}
        placeholder="Ex.: lesão na raiz mesial do 36"
        hint={picked.length > 1 ? "Tipo, data, dentes e texto valem para todos os arquivos deste envio." : undefined}
      />
      {error ? <Alert>{error}</Alert> : null}
      <Button type="submit" disabled={status !== null}>
        {status ?? "Salvar na ficha"}
      </Button>
    </form>
  );
}

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("imagem inválida"));
    img.src = src;
  });
}

async function shrinkPhoto(img: HTMLImageElement): Promise<Blob> {
  let blob: Blob | null = null;
  for (const [side, quality] of PHOTO_STEPS) {
    blob = await resize(img, side, quality);
    if (blob.size <= PHOTO_TARGET_BYTES) break;
  }
  return blob!;
}

/** Reduz para caber no lado máximo. Regravar também tira da foto a localização de onde ela foi feita. */
async function resize(img: HTMLImageElement, side: number, quality: number): Promise<Blob> {
  const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas indisponível");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("falha ao converter");
  return blob;
}
