"use client";

import { useEffect, useRef, useState } from "react";

type Phase = "escolher" | "pendente" | "aprovado" | "recusado";

const DAY: { time: string; patient?: string; procedure?: string }[] = [
  { time: "14:00", patient: "Marcos Lima", procedure: "Limpeza" },
  { time: "14:30" },
  { time: "15:00" },
  { time: "15:30", patient: "Júlia Reis", procedure: "Avaliação" },
  { time: "16:00" },
  { time: "16:30", patient: "Paulo Nunes", procedure: "Restauração" },
];
const FREE = DAY.filter((r) => !r.patient).map((r) => r.time);

/** Demonstração: o visitante pede um horário como paciente e aprova como consultório. */
export function BookingDemo() {
  const [slot, setSlot] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("escolher");
  const result = useRef<HTMLDivElement>(null);

  // Os botões Aprovar/Recusar somem depois do clique: leva o foco para o resultado.
  useEffect(() => {
    if (phase === "aprovado" || phase === "recusado") result.current?.focus({ preventScroll: true });
  }, [phase]);

  const choose = (time: string) => {
    setSlot(time);
    setPhase("pendente");
  };
  const restart = () => {
    setSlot(null);
    setPhase("escolher");
  };
  const decided = phase === "aprovado" || phase === "recusado";

  return (
    <div className="grid items-start gap-4 sm:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] sm:gap-0">
      <section
        aria-label="Demonstração: celular do paciente"
        className="relative z-10 rounded-[1.75rem] border-[6px] border-tinta bg-white p-4 sm:mt-14 sm:-mr-5"
      >
        <p className="text-sm text-slate-600">No celular do paciente</p>
        <p className="mt-2 font-display text-lg font-bold">Consultório Sorriso</p>
        <p className="text-sm text-slate-600">Dra. Ana, terça-feira</p>
        <p className="mt-4 text-sm font-semibold">Escolha um horário e veja o que acontece</p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {FREE.map((time) => (
            <button
              key={time}
              type="button"
              onClick={() => choose(time)}
              disabled={decided}
              aria-pressed={slot === time}
              className={`min-h-11 rounded-lg border text-sm font-semibold tabular-nums transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                slot === time
                  ? "border-brand bg-brand text-white"
                  : "border-slate-400 bg-white enabled:hover:border-brand enabled:hover:bg-porcelana disabled:text-slate-500"
              }`}
            >
              {time}
            </button>
          ))}
        </div>
        <div aria-live="polite" className="mt-4 min-h-24 text-sm leading-snug">
          {phase === "escolher" ? (
            <p className="text-slate-600">O paciente só vê os horários que estão livres na agenda.</p>
          ) : null}
          {phase === "pendente" ? (
            <p>
              <strong>Pedido enviado para as {slot}.</strong> O consultório vai conferir e confirmar pelo WhatsApp.
            </p>
          ) : null}
          {phase === "aprovado" ? (
            <p className="rounded-xl rounded-tl-sm bg-porcelana p-3">
              Olá, Carla! Sua consulta no Consultório Sorriso está confirmada para terça-feira, às {slot}, com Dra. Ana. Até lá!
            </p>
          ) : null}
          {phase === "recusado" ? (
            <p className="rounded-xl rounded-tl-sm bg-porcelana p-3">
              Olá, Carla! Infelizmente não conseguimos atender no horário pedido. Você pode escolher outro horário pelo link.
            </p>
          ) : null}
        </div>
      </section>

      <section
        aria-label="Demonstração: agenda do consultório"
        className="rounded-2xl border border-slate-300 bg-white pb-3"
      >
        <div className="px-4 py-3 sm:pl-9">
          <p className="text-sm text-slate-600">Na agenda do consultório</p>
          <p className="mt-1 font-display text-lg font-bold">Dra. Ana, terça-feira</p>
        </div>
        <ol>
          {DAY.map((row) => {
            const mine = row.time === slot;
            return (
              <li key={row.time} className="flex border-t border-slate-200 sm:pl-5">
                <span className="w-16 shrink-0 py-3 pl-4 text-sm text-slate-600 tabular-nums">{row.time}</span>
                <div className="min-h-12 min-w-0 flex-1 p-1 pr-3">
                  {row.patient ? (
                    <div className="flex min-h-10 flex-wrap items-center gap-x-2 rounded-md bg-porcelana px-3 py-1 text-sm">
                      <span className="font-semibold">{row.patient}</span>
                      <span className="text-slate-600">{row.procedure}</span>
                    </div>
                  ) : null}
                  {mine && phase === "pendente" ? (
                    <div className="rounded-md bg-cera px-3 py-2 text-sm">
                      <p>
                        <strong>Carla Dias</strong> pediu este horário
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setPhase("aprovado")}
                          className="min-h-11 rounded-lg bg-brand px-4 font-semibold text-white hover:bg-brand-dark focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand"
                        >
                          Aprovar
                        </button>
                        <button
                          type="button"
                          onClick={() => setPhase("recusado")}
                          className="min-h-11 rounded-lg bg-white px-4 font-semibold hover:bg-cera-claro focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand"
                        >
                          Recusar
                        </button>
                      </div>
                    </div>
                  ) : null}
                  {mine && phase === "aprovado" ? (
                    <div className="flex min-h-10 flex-wrap items-center gap-x-2 rounded-md bg-brand px-3 py-1 text-sm text-white">
                      <span className="font-semibold">Carla Dias</span>
                      <span>Confirmada</span>
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
        {decided ? (
          <div
            ref={result}
            tabIndex={-1}
            className="mx-3 mt-2 flex flex-wrap items-center justify-between gap-2 text-sm outline-none sm:ml-9"
          >
            <span>
              {phase === "aprovado"
                ? "Na agenda, com a mensagem ao paciente já escrita."
                : "O horário voltou a ficar livre."}
            </span>
            <button
              type="button"
              onClick={restart}
              className="min-h-11 font-semibold text-brand underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-brand"
            >
              Repetir
            </button>
          </div>
        ) : null}
      </section>
    </div>
  );
}
