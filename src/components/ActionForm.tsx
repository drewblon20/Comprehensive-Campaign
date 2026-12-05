"use client";

import { startTransition, useActionState, useState } from "react";
import type { FormState } from "@/app/actions";

type Props = {
  action: (state: FormState, fd: FormData) => Promise<FormState>;
  submitLabel: string;
  className?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
};

export function Submit({ label, pending, className = "btn" }: { label: string; pending: boolean; className?: string }) {
  return (
    <button type="submit" className={className} disabled={pending} aria-disabled={pending}>
      {pending ? "Working…" : label}
    </button>
  );
}

export function ActionForm({ action, submitLabel, className, children, footer }: Props) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [copied, setCopied] = useState(false);
  return (
    <form
      className={className ?? "form"}
      noValidate
      // Submitting through onSubmit (not the action prop) keeps what people typed
      // when the server returns an error; React resets action-prop forms.
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => formAction(fd));
      }}
    >
      {children}
      {state?.error && (
        <p className="msg err" role="alert">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <div className="msg ok" role="status">
          <p>{state.ok}</p>
          {state.link && (
            <div className="copyrow">
              <code>{state.link}</code>
              <button
                type="button"
                className="btn ghost sm"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(state.link!);
                    setCopied(true);
                  } catch {
                    setCopied(false);
                  }
                }}
              >
                {copied ? "Copied" : "Copy link"}
              </button>
            </div>
          )}
        </div>
      )}
      <div className="formfoot">
        <Submit label={submitLabel} pending={pending} />
        {footer}
      </div>
    </form>
  );
}
