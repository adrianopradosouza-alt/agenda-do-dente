"use client";

import { Button } from "@/components/ui";

export function PrintButton({ label = "Imprimir ou salvar em PDF" }: { label?: string }) {
  return (
    <Button type="button" onClick={() => window.print()}>
      {label}
    </Button>
  );
}
