import type { ReactNode } from "react";
import { BrandLogo, BrandMark } from "@/components/brand";
import { Skeleton } from "@/components/ui";

/** Moldura do menu, igual na área do consultório e no painel do administrador. */
export const sidebar =
  "fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-slate-200 bg-white lg:flex print:hidden";
export const mobileBar =
  "sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-slate-200 bg-white px-4 sm:px-6 lg:hidden print:hidden";

/** Topo do menu: a marca do sistema e, abaixo, de quem é a área (consultório ou administração). */
export function MenuHeader({ children }: { children: ReactNode }) {
  return (
    <div className="shrink-0 border-b border-slate-200">
      <div className="flex h-16 items-center pl-4 pr-14 lg:pr-4">
        <BrandLogo className="h-7" />
      </div>
      <div className="flex min-h-14 items-center border-t border-slate-100 px-4 py-2.5">{children}</div>
    </div>
  );
}

/** Conteúdo da barra do celular: de quem é a área à esquerda e a marca do sistema à direita (só o símbolo em telas estreitas). */
export function MobileBarTitle({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="min-w-0 flex-1">{children}</div>
      <BrandMark className="h-7 sm:hidden" />
      <BrandLogo className="hidden h-7 shrink-0 sm:block" />
    </>
  );
}

export function MenuFallback() {
  return (
    <>
      <div className={`${sidebar} `}>
        <MenuHeader>
          <Skeleton className="h-9 w-full" />
        </MenuHeader>
        <div className="space-y-3 p-4">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-9" />
          ))}
        </div>
      </div>
      <div className={mobileBar}>
        <MobileBarTitle>
          <Skeleton className="h-9 w-48 max-w-full" />
        </MobileBarTitle>
      </div>
    </>
  );
}
