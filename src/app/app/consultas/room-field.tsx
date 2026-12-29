"use client";

import { useEffect, useRef, useState } from "react";
import { Select } from "@/components/ui";
import type { Room } from "@/lib/rooms";

const SCHEDULE_FIELDS = ["data", "hora", "duracao"];

/**
 * Escolha da sala. Acompanha a data, o horário e a duração do formulário e não deixa
 * escolher uma sala já ocupada. A garantia final é do banco.
 */
export function RoomField({
  rooms,
  roomId,
  appointmentId,
  check = true,
}: {
  rooms: Room[];
  roomId?: string | null;
  /** Consulta em edição, para ela não conflitar com ela mesma. */
  appointmentId?: string;
  /** false quando a consulta não ocupa a sala (cancelada ou falta). */
  check?: boolean;
}) {
  const select = useRef<HTMLSelectElement>(null);
  const [selected, setSelected] = useState(roomId ?? "");
  const [busy, setBusy] = useState<Record<string, string>>({});

  useEffect(() => {
    const form = select.current?.form;
    if (!form || !check) return;
    let request: AbortController | null = null;

    async function load() {
      request?.abort();
      const current = (request = new AbortController());
      const data = new FormData(form!);
      const query = new URLSearchParams(SCHEDULE_FIELDS.map((f) => [f, String(data.get(f) ?? "")]));
      if (appointmentId) query.set("consulta", appointmentId);
      try {
        const complete = SCHEDULE_FIELDS.every((f) => query.get(f));
        const res = complete ? await fetch(`/app/consultas/salas?${query}`, { signal: current.signal }) : null;
        const next = res?.ok ? await res.json() : {};
        if (!current.signal.aborted) setBusy(next);
      } catch {
        // Sem conexão ou consulta substituída por outra: o banco ainda confere ao salvar.
        if (!current.signal.aborted) setBusy({});
      }
    }
    const onChange = (e: Event) => {
      if (SCHEDULE_FIELDS.includes((e.target as HTMLInputElement).name)) void load();
    };
    // Os campos só voltam ao valor inicial depois do evento.
    const onReset = () =>
      setTimeout(() => {
        setSelected(select.current?.value ?? "");
        void load();
      });

    void load();
    form.addEventListener("change", onChange);
    form.addEventListener("reset", onReset);
    return () => {
      request?.abort();
      form.removeEventListener("change", onChange);
      form.removeEventListener("reset", onReset);
    };
  }, [appointmentId, check]);

  const conflict = busy[selected];
  useEffect(() => {
    select.current?.setCustomValidity(conflict ? "Esta sala já está ocupada nesse horário. Escolha outra." : "");
  }, [conflict]);

  return (
    <div className="space-y-1">
      <Select
        ref={select}
        label="Sala (opcional)"
        name="sala"
        defaultValue={roomId ?? ""}
        onChange={(e) => setSelected(e.target.value)}
        aria-describedby={conflict ? "sala-ocupada" : undefined}
      >
        <option value="">Sem sala definida</option>
        {rooms.map((r) => (
          // A opção escolhida não é desativada: o navegador deixaria de enviá-la sem avisar.
          <option key={r.id} value={r.id} disabled={Boolean(busy[r.id]) && r.id !== selected}>
            {r.name}
            {busy[r.id] ? ` (ocupada ${busy[r.id]})` : ""}
          </option>
        ))}
      </Select>
      {conflict ? (
        <p id="sala-ocupada" role="alert" className="text-sm text-red-700">
          Esta sala já tem consulta das {conflict.replace("–", " às ")}. Escolha outra sala ou outro horário.
        </p>
      ) : null}
    </div>
  );
}
