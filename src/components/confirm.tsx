"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type ReactNode,
} from "react";
import { requestFormReset } from "react-dom";
import { Button } from "@/components/ui";

/** Textos da janela de confirmação. "details" mostra o valor digitado em cada campo do formulário. */
export type ConfirmText = {
  title: string;
  message?: string;
  danger?: boolean;
  details?: { label: string; name: string }[];
};

type Request = Omit<ConfirmText, "details"> & { confirmLabel: string; rows?: { label: string; value: string }[] };
type Ask = (request: Request) => Promise<boolean>;

const ConfirmContext = createContext<Ask | null>(null);

/** Abre a janela de confirmação e devolve true só se a pessoa confirmar. */
export function useConfirm(): Ask {
  const ask = useContext(ConfirmContext);
  if (!ask) throw new Error("useConfirm precisa estar dentro de ConfirmProvider.");
  return ask;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<Request | null>(null);
  const answer = useRef<((ok: boolean) => void) | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);

  const ask = useCallback<Ask>(
    (next) =>
      new Promise<boolean>((resolve) => {
        answer.current?.(false);
        answer.current = resolve;
        setRequest(next);
      }),
    [],
  );

  const finish = useCallback((ok: boolean) => {
    answer.current?.(ok);
    answer.current = null;
    setRequest(null);
  }, []);

  useEffect(() => {
    if (!request) return;
    const el = dialog.current;
    // Nas ações destrutivas o foco fica em "Voltar", para um Enter a mais não confirmar sem querer.
    if (el && !el.open) el.showModal();
    if (!request.danger) confirmButton.current?.focus();
  }, [request]);

  return (
    <ConfirmContext value={ask}>
      {children}
      {request ? (
        <dialog
          ref={dialog}
          aria-labelledby="confirm-title"
          aria-describedby={request.message ? "confirm-message" : undefined}
          onCancel={(e) => {
            e.preventDefault();
            finish(false);
          }}
          onClose={() => finish(false)}
          onClick={(e) => {
            if (e.target === e.currentTarget) finish(false);
          }}
          className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-900/50"
        >
          <div className="space-y-4 p-6">
            <h2 id="confirm-title" className="text-lg font-bold break-words">
              {request.title}
            </h2>
            {request.rows?.length ? (
              <dl className="space-y-1.5 rounded-lg bg-slate-50 px-4 py-3 text-sm">
                {request.rows.map((r) => (
                  <div key={r.label} className="flex gap-3">
                    <dt className="w-24 shrink-0 text-slate-500">{r.label}</dt>
                    <dd className="min-w-0 font-medium break-words">{r.value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {request.message ? (
              <p id="confirm-message" className="text-sm text-slate-600">
                {request.message}
              </p>
            ) : null}
            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="secondary" onClick={() => finish(false)}>
                Voltar
              </Button>
              <Button
                ref={confirmButton}
                type="button"
                variant={request.danger ? "dangerSolid" : "primary"}
                onClick={() => finish(true)}
              >
                {request.confirmLabel}
              </Button>
            </div>
          </div>
        </dialog>
      ) : null}
    </ConfirmContext>
  );
}

/** Monta o pedido de confirmação a partir do que está preenchido no formulário. */
export function requestFor(form: HTMLFormElement, text: ConfirmText, confirmLabel: string): Request {
  const { details, ...rest } = text;
  const rows = details
    ?.map(({ label, name }) => ({ label, value: fieldValue(form.elements.namedItem(name)) }))
    .filter((r) => r.value);
  return { ...rest, rows, confirmLabel };
}

function fieldValue(el: Element | RadioNodeList | null): string {
  if (el instanceof HTMLSelectElement) return el.selectedOptions[0]?.text.trim() ?? "";
  if (el instanceof HTMLInputElement) {
    if (el.type === "checkbox") return el.checked ? "Sim" : "Não";
    if (el.type === "date") return el.value.split("-").reverse().join("/");
  }
  // Opções de marcar: mostra o texto da opção ("Não"), não o valor interno ("nao").
  if (el instanceof RadioNodeList) {
    const chosen = [...el].find((r): r is HTMLInputElement => r instanceof HTMLInputElement && r.checked);
    if (chosen) return chosen.labels?.[0]?.innerText.trim() || chosen.value;
  }
  return el && "value" in el ? String(el.value).trim() : "";
}

/** Formulário que só chama a ação depois da confirmação. O botão da janela repete o texto do botão clicado. */
export function ConfirmForm({
  action,
  confirm,
  className,
  children,
}: {
  action: (form: FormData) => Promise<void>;
  confirm: ConfirmText;
  className?: string;
  children: ReactNode;
}) {
  const ask = useConfirm();
  const ref = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();

  async function run(data: FormData, submitter?: HTMLElement | null) {
    const form = ref.current;
    if (!form || pending) return;
    const button = submitter ?? form.querySelector("button");
    if (!(await ask(requestFor(form, confirm, button?.textContent?.trim() || "Confirmar")))) return;
    startTransition(async () => {
      requestFormReset(form);
      await action(data);
    });
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    void run(new FormData(e.currentTarget, submitter), submitter);
  }

  return (
    <form
      ref={ref}
      onSubmit={submit}
      // Só é usada quando o envio acontece antes de a página terminar de carregar: também pede confirmação.
      action={(data) => {
        void run(data);
      }}
      aria-busy={pending}
      className={`${className ?? ""} aria-busy:pointer-events-none aria-busy:opacity-60`}
    >
      {children}
    </form>
  );
}
