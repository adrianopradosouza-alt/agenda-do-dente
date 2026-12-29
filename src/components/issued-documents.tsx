import Link from "next/link";
import { Card } from "@/components/ui";
import type { IssuedDocument } from "@/lib/documents";
import { formatDateBR } from "@/lib/time";

const TONES = {
  red: "bg-red-100 text-red-700",
  amber: "bg-amber-100 text-amber-800",
  slate: "bg-slate-200 text-slate-700",
};

/** Área "Documentos emitidos" da ficha. Mostra os mais novos e guarda o resto em "Ver todos". */
export function IssuedDocuments({ documents, wide = false }: { documents: IssuedDocument[]; wide?: boolean }) {
  const visible = wide ? 6 : 5;
  const grid = wide ? "grid gap-2 sm:grid-cols-2 lg:grid-cols-3" : "grid gap-2";
  const rest = documents.slice(visible);
  return (
    <Card>
      <h2 id="documentos" className="mb-3 scroll-mt-6 font-semibold">
        Documentos emitidos{documents.length ? ` (${documents.length})` : ""}
      </h2>
      {documents.length === 0 ? (
        <p className="text-sm text-slate-500">Nenhum documento emitido.</p>
      ) : (
        <List documents={documents.slice(0, visible)} className={grid} />
      )}
      {rest.length ? (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm font-medium text-brand">
            {rest.length === 1 ? "Ver mais 1 documento" : `Ver mais ${rest.length} documentos`}
          </summary>
          <List documents={rest} className={`mt-3 ${grid}`} />
        </details>
      ) : null}
    </Card>
  );
}

function List({ documents, className }: { documents: IssuedDocument[]; className: string }) {
  return (
    <ul className={className}>
      {documents.map((d) => (
        <li key={d.id} className="min-w-0">
          {/* Sem prefetch: abrir o documento fica registrado no histórico de acessos. */}
          <Link href={d.href} prefetch={false} className="block h-full rounded-lg border border-slate-200 p-3 text-sm hover:bg-slate-50">
            <span className="flex items-start justify-between gap-2">
              <span className="font-medium">{d.title}</span>
              {d.badge ? <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${TONES[d.badge.tone]}`}>{d.badge.text}</span> : null}
            </span>
            <span className="block break-words text-slate-500">
              {formatDateBR(d.date)} · {d.dentist}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
