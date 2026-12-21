"use client";

import { useState } from "react";

export function ColorPicker({ name, defaultValue, presets }: { name: string; defaultValue: string; presets: string[] }) {
  const [color, setColor] = useState(defaultValue);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        {presets.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setColor(c)}
            className={`h-9 w-9 rounded-full ring-offset-2 ${color.toLowerCase() === c ? "ring-2 ring-slate-900" : ""}`}
            style={{ background: c }}
            aria-label={`Usar a cor ${c}`}
          />
        ))}
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input
            type="color"
            name={name}
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="h-9 w-12 cursor-pointer rounded border border-slate-300"
            aria-label="Escolher outra cor"
          />
          Outra cor
        </label>
      </div>
      <div className="flex items-center gap-3 rounded-lg border border-slate-200 p-3">
        <span className="text-sm text-slate-500">Prévia:</span>
        <span className="rounded-lg px-4 py-2 text-sm font-semibold text-white" style={{ background: color }}>
          Nova consulta
        </span>
        <span className="text-sm font-medium" style={{ color }}>
          Link de exemplo
        </span>
      </div>
    </div>
  );
}
