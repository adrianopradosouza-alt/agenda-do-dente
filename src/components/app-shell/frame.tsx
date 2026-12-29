import { Skeleton } from "@/components/ui";

/** Moldura do menu, igual na área do consultório e no painel do administrador. */
export const sidebar =
  "fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-slate-200 bg-white lg:flex print:hidden";
export const mobileBar =
  "sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-slate-200 bg-white px-4 sm:px-6 lg:hidden print:hidden";

export function MenuFallback() {
  return (
    <>
      <div className={`${sidebar} gap-3 p-4`}>
        <Skeleton className="mb-4 h-9" />
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-9" />
        ))}
      </div>
      <div className={mobileBar}>
        <Skeleton className="h-9 w-48" />
      </div>
    </>
  );
}
