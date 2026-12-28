"use client";

import { useRef, useState, useTransition } from "react";
import { useConfirm } from "@/components/confirm";
import { createClient } from "@/lib/supabase/client";
import { setLogo } from "./actions";

const MAX_W = 600;
const MAX_H = 240;
const MAX_INPUT_BYTES = 15 * 1024 * 1024;

/**
 * Envia o logo direto do navegador para o Supabase Storage, depois de reduzir a imagem.
 * Assim aceita fotos grandes e qualquer formato que o navegador consiga abrir.
 */
export function LogoUploader({ clinicId }: { clinicId: string }) {
  const ask = useConfirm();
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  async function handle(file: File) {
    setError(null);
    if (!file.type.startsWith("image/")) return setError("Escolha um arquivo de imagem (PNG, JPG, WEBP ou SVG).");
    if (file.size > MAX_INPUT_BYTES) return setError("Imagem muito grande. Use uma de até 15 MB.");

    const ok = await ask({
      title: "Usar esta imagem como logo?",
      message: "Ela substitui o logo atual no topo do sistema.",
      rows: [{ label: "Arquivo", value: file.name }],
      confirmLabel: "Usar imagem",
    });
    if (!ok) return;

    try {
      setStatus("Preparando a imagem...");
      const blob = await shrink(file);
      setStatus("Enviando...");
      const ext = blob.type === "image/webp" ? "webp" : "png";
      const path = `${clinicId}/logo-${Date.now()}.${ext}`;
      const supabase = createClient();
      const { error: upError } = await supabase.storage
        .from("logos")
        .upload(path, blob, { contentType: blob.type, cacheControl: "31536000", upsert: false });
      if (upError) throw new Error(upError.message);
      startTransition(async () => {
        await setLogo(path);
      });
    } catch (e) {
      console.error(e);
      setStatus(null);
      setError("Não foi possível enviar o logo. Tente outra imagem ou recarregue a página.");
    }
  }

  const busy = pending || (status !== null && !error);
  return (
    <div className="space-y-2">
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handle(f);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        className="inline-flex items-center justify-center rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-dark disabled:opacity-50"
      >
        {busy ? (status ?? "Salvando...") : "Escolher imagem"}
      </button>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}

async function shrink(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("imagem inválida"));
      i.src = url;
    });
    const w0 = img.naturalWidth || MAX_W;
    const h0 = img.naturalHeight || MAX_H;
    const scale = Math.min(1, MAX_W / w0, MAX_H / h0);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w0 * scale));
    canvas.height = Math.max(1, Math.round(h0 * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas indisponível");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const toBlob = (type: string) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.9));
    const webp = await toBlob("image/webp");
    if (webp && webp.type === "image/webp") return webp;
    const png = await toBlob("image/png");
    if (!png) throw new Error("falha ao converter");
    return png;
  } finally {
    URL.revokeObjectURL(url);
  }
}
