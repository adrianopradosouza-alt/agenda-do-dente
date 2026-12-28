import Link from "next/link";
import { ConfirmForm } from "@/components/confirm";
import { Alert, Button, Card, Field } from "@/components/ui";
import { holidayDateLabel, holidayInYear, type Holiday } from "@/lib/holidays";
import { createHoliday, deleteHoliday, updateHoliday } from "./actions";

/** Feriados do consultório: nacionais (já vêm prontos) e locais, todos editáveis. */
export function HolidaysCard({
  holidays,
  year,
  thisYear,
  erro,
  ok,
}: {
  holidays: Holiday[];
  year: number;
  thisYear: number;
  erro: string | null;
  ok: string | null;
}) {
  const inYear = holidays
    .map((h) => ({ h, date: holidayInYear(h, year) }))
    .filter((x): x is { h: Holiday; date: string } => x.date !== null)
    .sort((a, b) => a.date.localeCompare(b.date));
  const yearLink = "rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50";

  return (
    <Card className="space-y-5">
      <div id="feriados" className="scroll-mt-6">
        <h2 className="font-semibold">Feriados</h2>
        <p className="text-sm text-slate-600">
          Estas datas ficam bloqueadas na agenda de todos os dentistas e no agendamento online. Quem for atender pode
          desbloquear a própria agenda em <Link href="/app/dentistas" className="text-brand underline">Dentistas</Link>.
          Consultas já marcadas não mudam.
        </p>
      </div>
      {erro ? <Alert>{erro}</Alert> : null}
      {ok ? <Alert kind="success">{ok}</Alert> : null}

      <div className="flex items-center gap-3">
        {year > thisYear ? (
          <Link href={`/app/configuracoes?ano=${year - 1}#feriados`} className={yearLink} aria-label={`Ver ${year - 1}`}>
            ‹
          </Link>
        ) : null}
        <span className="font-semibold">{year}</span>
        <Link href={`/app/configuracoes?ano=${year + 1}#feriados`} className={yearLink} aria-label={`Ver ${year + 1}`}>
          ›
        </Link>
      </div>

      <HolidayList
        title="Nacionais"
        empty="Nenhum feriado nacional neste ano."
        items={inYear.filter((x) => x.h.scope === "national")}
        year={year}
      />
      <HolidayList
        title="Locais"
        empty="Nenhum feriado local neste ano. Cadastre abaixo os da sua cidade e do seu estado."
        items={inYear.filter((x) => x.h.scope === "local")}
        year={year}
      />

      <ConfirmForm key={`novo-${year}-${holidays.length}`} action={createHoliday} confirm={{ title: "Adicionar este feriado?", message: "A data fica bloqueada para todos os dentistas e no agendamento online.", details: [{ label: "Nome", name: "nome" }, { label: "Data", name: "data" }, { label: "Todo ano", name: "todo_ano" }] }} className="space-y-4 rounded-lg bg-slate-50 p-4">
        <h3 className="text-sm font-semibold">Adicionar feriado local</h3>
        <input type="hidden" name="ano" value={year} />
        <HolidayFields name="" date="" yearly />
        <p className="text-xs text-slate-500">
          Carnaval e Corpus Christi não são feriados nacionais. Se o consultório fecha nesses dias, adicione aqui sem
          marcar “Repete todo ano”, porque a data muda.
        </p>
        <Button type="submit">Adicionar feriado</Button>
      </ConfirmForm>
    </Card>
  );
}

function HolidayList({
  title,
  empty,
  items,
  year,
}: {
  title: string;
  empty: string;
  items: { h: Holiday; date: string }[];
  year: number;
}) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-slate-700">{title}</h3>
      {items.length === 0 ? (
        <p className="text-sm text-slate-500">{empty}</p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {items.map(({ h, date }) => (
            <li key={`${h.id}-${h.day}-${h.name}-${h.yearly}-${year}`}>
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center gap-4 px-4 py-2.5 text-sm hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
                  <span className="flex min-w-0 flex-1 flex-col gap-x-4 sm:flex-row sm:items-center">
                    <span className="shrink-0 text-slate-600 sm:w-28">{holidayDateLabel(date)}</span>
                    <span className="min-w-0 flex-1 font-medium break-words">{h.name}</span>
                    <span className="text-xs text-slate-500">{h.yearly ? "Todo ano" : `Só em ${year}`}</span>
                  </span>
                  <span className="font-medium text-brand group-open:hidden">Editar</span>
                  <span className="hidden font-medium text-slate-500 group-open:inline">Fechar</span>
                </summary>
                <div className="space-y-3 bg-slate-50 px-4 py-4">
                  <ConfirmForm action={updateHoliday} confirm={{ title: "Salvar as alterações do feriado?", details: [{ label: "Nome", name: "nome" }, { label: "Data", name: "data" }, { label: "Todo ano", name: "todo_ano" }] }} className="space-y-4">
                    <input type="hidden" name="id" value={h.id} />
                    <input type="hidden" name="ano" value={year} />
                    <HolidayFields name={h.name} date={date} yearly={h.yearly} />
                    <Button type="submit">Salvar feriado</Button>
                  </ConfirmForm>
                  <ConfirmForm action={deleteHoliday} confirm={{ title: `Excluir o feriado ${h.name}?`, message: h.yearly ? "Ele sai de todos os anos e a data volta a ficar livre na agenda." : "A data volta a ficar livre na agenda.", danger: true }}>
                    <input type="hidden" name="id" value={h.id} />
                    <input type="hidden" name="ano" value={year} />
                    <Button variant="danger">{h.yearly ? "Excluir de todos os anos" : "Excluir"}</Button>
                  </ConfirmForm>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function HolidayFields({ name, date, yearly }: { name: string; date: string; yearly: boolean }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome" name="nome" defaultValue={name} maxLength={80} placeholder="Ex.: Aniversário da cidade" required />
        <Field label="Data" name="data" type="date" defaultValue={date} required />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="todo_ano" defaultChecked={yearly} className="h-4 w-4" />
        Repete todo ano, na mesma data
      </label>
    </>
  );
}
