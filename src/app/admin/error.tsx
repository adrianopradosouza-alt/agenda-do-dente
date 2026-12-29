"use client";

import { Button, Card } from "@/components/ui";

export default function AdminError() {
  return (
    <Card className="space-y-4">
      <h1 className="text-lg font-bold">Não foi possível carregar o painel</h1>
      <p className="text-sm text-slate-600">
        Tente de novo em instantes. Se acabou de publicar uma atualização, confira se o SQL dela já foi rodado no Supabase.
      </p>
      <Button type="button" onClick={() => window.location.reload()}>
        Tentar de novo
      </Button>
    </Card>
  );
}
