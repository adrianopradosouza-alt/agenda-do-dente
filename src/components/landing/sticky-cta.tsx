"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/** Barra fixa no celular: aparece só quando nenhum outro botão de teste ([data-cta]) está na tela. */
export function StickyCta({ label, price, buyLabel, buyHref }: { label: string; price: string; buyLabel: string; buyHref: string | null }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScreen = new Set<Element>();
    const observer = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) onScreen.add(e.target);
        else onScreen.delete(e.target);
      }
      setVisible(onScreen.size === 0);
    });
    document.querySelectorAll("[data-cta]").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  if (!visible) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-slate-300 bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden">
      {buyHref ? (
        <a
          href={buyHref}
          className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border-2 border-brand px-2 text-center text-sm leading-tight font-semibold text-brand"
        >
          {buyLabel}
        </a>
      ) : (
        <span className="text-sm leading-tight font-semibold">{price}</span>
      )}
      <Link
        href="/cadastro"
        className="inline-flex min-h-11 items-center justify-center rounded-lg bg-brand px-4 text-center text-sm leading-tight font-semibold text-white"
      >
        {label}
      </Link>
    </div>
  );
}
