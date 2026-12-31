import { connection } from "next/server";
import { Suspense } from "react";
import { Alert, Button, ButtonLink, Card, Field, Logo, Skeleton } from "@/components/ui";
import { messageFor } from "@/lib/messages";
import { ROLE_LABELS, isMemberRole } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { acceptInvite } from "./actions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function ConvitePage(props: PageProps<"/convite/[token]">) {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6 py-12">
      <div className="flex justify-center">
        <Logo className="h-11" />
      </div>
      <Card>
        <Suspense fallback={<Skeleton className="h-56" />}>
          <Invite {...props} />
        </Suspense>
      </Card>
    </main>
  );
}

async function Invite({ params, searchParams }: PageProps<"/convite/[token]">) {
  // Lê a sessão, que depende da hora: só por requisição, nunca no prerender.
  await connection();
  const { token } = await params;
  const sp = await searchParams;
  const erro = messageFor(typeof sp.erro === "string" ? sp.erro : null);

  const supabase = await createClient();
  const { data } = UUID.test(token)
    ? await supabase.rpc("get_invite", { p_token: token })
    : { data: null };
  type InviteInfo = { clinic_name: string; email: string; role: string; expired: boolean; accepted: boolean };
  const invite = (Array.isArray(data) ? data[0] : null) as InviteInfo | null;

  if (!invite) return <Alert>Convite não encontrado.</Alert>;
  if (invite.accepted) return <Alert>Este convite já foi usado.</Alert>;
  if (invite.expired) return <Alert>Este convite expirou. Peça um novo ao consultório.</Alert>;

  const roleLabel = isMemberRole(invite.role) ? ROLE_LABELS[invite.role] : invite.role;
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  const next = `/convite/${token}`;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Convite para {invite.clinic_name}</h1>
      <p className="text-sm text-slate-600">
        Você foi convidado(a) como <strong>{roleLabel}</strong>, pelo e-mail{" "}
        <strong>{invite.email}</strong>.
      </p>
      {erro ? <Alert>{erro}</Alert> : null}

      {!user ? (
        <div className="flex flex-col gap-2">
          <ButtonLink
            href={`/cadastro?next=${encodeURIComponent(next)}&email=${encodeURIComponent(invite.email)}`}
          >
            Criar conta e aceitar
          </ButtonLink>
          <ButtonLink
            variant="secondary"
            href={`/entrar?next=${encodeURIComponent(next)}&email=${encodeURIComponent(invite.email)}`}
          >
            Já tenho conta
          </ButtonLink>
        </div>
      ) : user.email?.toLowerCase() !== invite.email.toLowerCase() ? (
        <div className="space-y-3">
          <Alert>
            Você está conectado(a) como {user.email}. Saia e entre com {invite.email} para aceitar.
          </Alert>
          <form action="/auth/sair" method="post">
            <Button variant="secondary" className="w-full">
              Sair
            </Button>
          </form>
        </div>
      ) : (
        <form action={acceptInvite} className="space-y-4">
          <input type="hidden" name="token" value={token} />
          <Field label="Seu nome" name="full_name" placeholder="Como a equipe vai ver você" required />
          <Button type="submit" className="w-full">
            Aceitar convite
          </Button>
        </form>
      )}
    </div>
  );
}
