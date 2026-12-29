"use client";

/** Filtro da agenda: todos os dentistas ou um deles. Aplica assim que a pessoa escolhe. */
export function DentistFilter({ dentists, selected }: { dentists: { id: string; name: string }[]; selected: string }) {
  return (
    <select
      // A key refaz o campo quando a agenda muda por um link (sem ela, ficaria com a escolha antiga).
      key={selected}
      name="dentista"
      defaultValue={selected}
      onChange={(e) => e.currentTarget.form?.requestSubmit()}
      aria-label="Mostrar a agenda de"
      className="min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm"
    >
      <option value="">Todos os dentistas</option>
      {dentists.map((d) => (
        <option key={d.id} value={d.id}>
          {d.name}
        </option>
      ))}
    </select>
  );
}
