import { headers } from "next/headers";
import { Suspense } from "react";
import { ConfirmForm } from "@/components/confirm";
import { Alert, Button, Card, Field, Select, Skeleton } from "@/components/ui";
import { messageFor } from "@/lib/messages";
import { ASSIGNABLE_ROLES, ROLE_LABELS, isManager, type MemberRole } from "@/lib/roles";
import { requireClinic } from "@/lib/session";
import { changeRole, inviteMember, removeMember, revokeInvite } from "./actions";

export default function EquipePage({ searchParams }: PageProps<"/app/equipe">) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Equipe</h1>
      <Suspense fallback={<Skeleton className="h-64" />}>
        <Team searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Team({ searchParams }: { searchParams: PageProps<"/app/equipe">["searchParams"] }) {
  const sp = await searchParams;
  const { supabase, user, active } = await requireClinic();
  const manager = isManager(active.role);
  const erro = messageFor(typeof sp.erro === "string" ? sp.erro : null);

  const { data: members } = await supabase
    .from("clinic_members")
    .select("user_id, full_name, email, role")
    .eq("clinic_id", active.clinicId)
    .order("created_at");

  return (
    <>
      {erro ? <Alert>{erro}</Alert> : null}
      {sp.ok === "convite" ? (
        <Alert kind="success">
          Convite criado. Copie o link abaixo e envie para a pessoa por WhatsApp ou e-mail.
        </Alert>
      ) : null}

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-slate-500">
            <tr>
              <th className="px-6 py-3 font-medium">Nome</th>
              <th className="px-6 py-3 font-medium">E-mail</th>
              <th className="px-6 py-3 font-medium">Papel</th>
              {manager ? <th className="px-6 py-3" /> : null}
            </tr>
          </thead>
          <tbody>
            {(members ?? []).map((m) => {
              const memberRole = m.role as MemberRole;
              const editable = manager && memberRole !== "owner" && m.user_id !== user.id;
              return (
                <tr key={m.user_id} className="border-b border-slate-100 last:border-0">
                  <td className="px-6 py-3 font-medium">{m.full_name}</td>
                  <td className="px-6 py-3 text-slate-600">{m.email}</td>
                  <td className="px-6 py-3">
                    {editable ? (
                      <ConfirmForm action={changeRole} confirm={{ title: `Mudar o papel de ${m.full_name}?`, message: "O acesso da pessoa muda na hora.", details: [{ label: "Novo papel", name: "role" }] }} className="flex gap-2">
                        <input type="hidden" name="user_id" value={m.user_id} />
                        <Select name="role" defaultValue={memberRole} aria-label="Papel">
                          {ASSIGNABLE_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABELS[r]}
                            </option>
                          ))}
                        </Select>
                        <Button variant="secondary">Salvar</Button>
                      </ConfirmForm>
                    ) : (
                      ROLE_LABELS[memberRole]
                    )}
                  </td>
                  {manager ? (
                    <td className="px-6 py-3 text-right">
                      {editable ? (
                        <ConfirmForm action={removeMember} confirm={{ title: `Remover ${m.full_name} da equipe?`, message: "A pessoa perde o acesso ao consultório.", danger: true }}>
                          <input type="hidden" name="user_id" value={m.user_id} />
                          <Button variant="danger">Remover</Button>
                        </ConfirmForm>
                      ) : null}
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      {manager ? <Invites clinicId={active.clinicId} /> : null}
    </>
  );
}

async function Invites({ clinicId }: { clinicId: string }) {
  const { supabase } = await requireClinic();
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const base = `${proto}://${host}`;

  const { data: invites } = await supabase
    .from("clinic_invites")
    .select("id, email, role, token, expires_at")
    .eq("clinic_id", clinicId)
    .is("accepted_at", null)
    .order("created_at", { ascending: false });

  return (
    <Card>
      <h2 className="mb-4 font-semibold">Convidar pessoa</h2>
      <ConfirmForm action={inviteMember} confirm={{ title: "Gerar este convite?", details: [{ label: "E-mail", name: "email" }, { label: "Papel", name: "role" }] }} className="grid gap-4 sm:grid-cols-[1fr_200px_auto] sm:items-end">
        <Field label="E-mail" name="email" type="email" required />
        <Select label="Papel" name="role" defaultValue="reception">
          {ASSIGNABLE_ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </Select>
        <Button type="submit">Gerar convite</Button>
      </ConfirmForm>

      {invites && invites.length > 0 ? (
        <div className="mt-6 space-y-3">
          <h3 className="text-sm font-semibold text-slate-700">Convites pendentes</h3>
          {invites.map((inv) => {
            const expired = new Date(inv.expires_at) < new Date();
            return (
              <div key={inv.id} className="space-y-2 rounded-lg border border-slate-200 p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong>{inv.email}</strong> · {ROLE_LABELS[inv.role as MemberRole]}
                    {expired ? <span className="ml-2 text-red-700">(expirado)</span> : null}
                  </span>
                  <ConfirmForm action={revokeInvite} confirm={{ title: `Cancelar o convite de ${inv.email}?`, message: "O link enviado deixa de funcionar.", danger: true }}>
                    <input type="hidden" name="invite_id" value={inv.id} />
                    <Button variant="danger">Cancelar convite</Button>
                  </ConfirmForm>
                </div>
                {!expired ? (
                  <input
                    readOnly
                    value={`${base}/convite/${inv.token}`}
                    aria-label="Link do convite"
                    className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs"
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </Card>
  );
}
