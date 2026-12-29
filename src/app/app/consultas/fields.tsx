import { Field, Select } from "@/components/ui";
import type { Room } from "@/lib/rooms";
import type { PlanStep } from "@/lib/plans";
import { CareField } from "./care-field";
import { RoomField } from "./room-field";
import { DURATIONS, type Dentist } from "@/lib/agenda";

export function AppointmentFields({
  dentists,
  dentistId,
  date,
  time,
  duration,
  procedure,
  notes,
  procedures = [],
  rooms = [],
  roomId,
  appointmentId,
  occupiesRoom,
  care,
}: {
  dentists: Dentist[];
  dentistId?: string;
  date: string;
  time?: string;
  duration: number;
  procedure?: string | null;
  notes?: string | null;
  procedures?: string[];
  rooms?: Room[];
  roomId?: string | null;
  appointmentId?: string;
  occupiesRoom?: boolean;
  /** Vínculo com o plano de tratamento. Ausente sem o SQL do plano ou depois da conclusão: fica só o texto livre. */
  care?: { steps: PlanStep[]; value?: string; note?: string | null; required?: boolean };
}) {
  const durations = DURATIONS.includes(duration) ? DURATIONS : [...DURATIONS, duration].sort((a, b) => a - b);
  return (
    <>
      <Select label="Dentista" name="dentista" defaultValue={dentistId ?? dentists[0]?.id} required>
        {dentists.map((d) => (
          <option key={d.id} value={d.id}>
            {d.full_name}
          </option>
        ))}
      </Select>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Data" name="data" type="date" defaultValue={date} required />
        <Field label="Horário" name="hora" type="time" defaultValue={time ?? ""} required />
        <Select label="Duração" name="duracao" defaultValue={String(duration)}>
          {durations.map((m) => (
            <option key={m} value={m}>
              {m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}min` : ""}`}
            </option>
          ))}
        </Select>
      </div>
      {rooms.length > 0 ? (
        <RoomField key={roomId ?? ""} rooms={rooms} roomId={roomId} appointmentId={appointmentId} check={occupiesRoom} />
      ) : null}
      {care ? <CareField key={care.value ?? ""} {...care} procedure={procedure} /> : <Field
        label="Procedimento (opcional)"
        name="procedimento"
        placeholder="Ex.: avaliação, limpeza, canal"
        defaultValue={procedure ?? ""}
        list="procedimentos"
        autoComplete="off"
      />}
      <datalist id="procedimentos">
        {procedures.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <label className="block space-y-1">
        <span className="text-sm font-medium text-slate-700">Observações (opcional)</span>
        <textarea
          name="observacoes"
          rows={2}
          defaultValue={notes ?? ""}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
        />
      </label>
    </>
  );
}
