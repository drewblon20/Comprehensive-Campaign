"use client";
import { startTransition, useActionState, useState } from "react";
import type { CodesState } from "@/app/mfa-actions";
import { Submit } from "./ActionForm";

/** Shows recovery codes once, with copy and download. */
function Codes({ codes, next }: { codes: string[]; next?: string }) {
  const [copied, setCopied] = useState(false);
  const text = `The Comprehensive Campaign recovery codes\nEach works once. Keep them somewhere safe.\n\n${codes.join("\n")}\n`;
  return (
    <div className="msg ok" role="status">
      <p><b>Save your recovery codes now.</b> Each one works once if you lose your phone. They won&apos;t be shown again.</p>
      <ul className="codes">{codes.map((c) => <li key={c}><code>{c}</code></li>)}</ul>
      <div className="tools">
        <button type="button" className="btn ghost sm" onClick={async () => { try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setCopied(false); } }}>{copied ? "Copied" : "Copy codes"}</button>
        <a className="btn ghost sm" download="cc-recovery-codes.txt" href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`}>Download</a>
        {next && <a className="btn sm" href={next}>I&apos;ve saved them, continue</a>}
      </div>
    </div>
  );
}

export function CodeForm({ action, label, next, hint }: { action: (s: CodesState, fd: FormData) => Promise<CodesState>; label: string; next?: string; hint: string }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  if (state?.codes) return <Codes codes={state.codes} next={next} />;
  return (
    <form className="form one" noValidate onSubmit={(e) => { e.preventDefault(); if (pending) return; const fd = new FormData(e.currentTarget); startTransition(() => formAction(fd)); }}>
      <label className="field" htmlFor="mfa_code">
        <span>Code</span>
        <input id="mfa_code" name="code" autoComplete="one-time-code" inputMode="numeric" required aria-describedby="mfa_code_h" />
        <small id="mfa_code_h" className="muted">{hint}</small>
      </label>
      {state?.error && <p className="msg err" role="alert">{state.error}</p>}
      <div className="formfoot"><Submit label={label} pending={pending} /></div>
    </form>
  );
}
