import { ConfirmForm } from "@/components/confirm";
import { Alert, Button, Card, Field } from "@/components/ui";
import type { Room } from "@/lib/rooms";
import { createRoom, deleteRoom, updateRoom } from "./actions";

/** Salas de atendimento: o consultório cria, nomeia, desativa e exclui. */
export function RoomsCard({ rooms, erro, ok }: { rooms: Room[]; erro: string | null; ok: string | null }) {
  return (
    <Card className="space-y-5">
      <div id="salas" className="scroll-mt-6">
        <h2 className="font-semibold">Salas</h2>
        <p className="text-sm text-slate-600">
          Se o consultório tem mais de uma sala, cadastre cada uma com o nome que quiser. Ao marcar uma consulta, dá para
          escolher a sala, e o sistema não deixa usar a mesma sala em dois atendimentos no mesmo horário.
        </p>
      </div>
      {erro ? <Alert>{erro}</Alert> : null}
      {ok ? <Alert kind="success">{ok}</Alert> : null}

      {rooms.length === 0 ? (
        <p className="text-sm text-slate-500">Nenhuma sala cadastrada. A agenda funciona normalmente sem salas.</p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {rooms.map((r) => (
            <li key={`${r.id}-${r.name}-${r.active}`}>
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center gap-4 px-4 py-2.5 text-sm hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0 flex-1 font-medium break-words">{r.name}</span>
                  {r.active ? null : (
                    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700">Desativada</span>
                  )}
                  <span className="font-medium text-brand group-open:hidden">Editar</span>
                  <span className="hidden font-medium text-slate-500 group-open:inline">Fechar</span>
                </summary>
                <div className="space-y-3 bg-slate-50 px-4 py-4">
                  <ConfirmForm action={updateRoom} confirm={{ title: "Salvar as alterações da sala?", details: [{ label: "Nome", name: "nome" }, { label: "Disponível", name: "ativa" }] }} className="space-y-4">
                    <input type="hidden" name="id" value={r.id} />
                    <Field label="Nome" name="nome" defaultValue={r.name} maxLength={60} required />
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" name="ativa" defaultChecked={r.active} className="h-4 w-4" />
                      Disponível para novos agendamentos
                    </label>
                    <Button type="submit">Salvar sala</Button>
                  </ConfirmForm>
                  <ConfirmForm action={deleteRoom} confirm={{ title: `Excluir a sala ${r.name}?`, message: "Só é possível excluir uma sala que nunca teve consulta.", danger: true }}>
                    <input type="hidden" name="id" value={r.id} />
                    <Button variant="danger">Excluir</Button>
                  </ConfirmForm>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}

      <ConfirmForm key={`nova-${rooms.length}`} action={createRoom} confirm={{ title: "Adicionar esta sala?", details: [{ label: "Nome", name: "nome" }] }} className="space-y-4 rounded-lg bg-slate-50 p-4">
        <h3 className="text-sm font-semibold">Adicionar sala</h3>
        <Field label="Nome" name="nome" maxLength={60} placeholder="Ex.: Sala 1, Sala de cirurgia" autoComplete="off" required />
        <Button type="submit">Adicionar sala</Button>
      </ConfirmForm>
    </Card>
  );
}
