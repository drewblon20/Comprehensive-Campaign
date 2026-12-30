"use client";

// Import several CRM exports at once: CC works out what each file is, puts them in the
// right order (constituents, gifts, actions, relationships), shows what each will do,
// and only saves when you confirm. Each file is sent on its own to stay under upload limits.
import { useRef, useState } from "react";
import { CRM_SYSTEMS, detectKind, parseCsv, type FileKind } from "@/lib/crm";
import { importCrm, previewCrmFile, type FilePreview } from "@/app/strategy-actions";

const ORDER: FileKind[] = ["constituents", "gifts", "actions", "relationships"];
const MAX = 4_000_000;

type Item = { file: File; kind: FileKind; preview?: FilePreview; result?: { ok?: string; error?: string } };

async function kindOf(f: File): Promise<FileKind> {
  const head = parseCsv((await f.slice(0, 8192).text()).replace(/^\uFEFF/, "").split(/\r?\n/)[0] ?? "")[0] ?? [];
  return detectKind(head);
}

function plan(p: FilePreview): string {
  if (p.error) return p.error;
  const n = (x: number, one: string, many = one + "s") => `${x.toLocaleString("en-US")} ${x === 1 ? one : many}`;
  const parts: string[] = [];
  if (p.kind === "constituents") parts.push(`${n(p.a, "new donor")}, ${n(p.b, "update")}`);
  if (p.kind === "gifts") parts.push(`${n(p.a, "new gift")}${p.b ? `, ${p.b.toLocaleString("en-US")} already here` : ""}; ${(p.linked ?? 0).toLocaleString("en-US")} of ${(p.a + p.b).toLocaleString("en-US")} match a donor`);
  if (p.kind === "actions") parts.push(`${n(p.a, "contact report")} will attach to a donor${p.b ? `; ${p.b} won't (no matching donor)` : ""}`);
  if (p.kind === "relationships") parts.push(`${n(p.a, "relationship")}${p.b ? `; ${p.b} name people who aren't here` : ""}`);
  if (p.skipped) parts.push(`${p.skipped} incomplete ${p.skipped === 1 ? "row" : "rows"} skipped`);
  return parts.join(". ") + ".";
}

export function BatchImport() {
  const [crm, setCrm] = useState<string>("Raiser's Edge NXT");
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState<"" | "preview" | "import">("");
  const [done, setDone] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function previewAll(files: File[], system = crm) {
    setDone(false);
    setBusy("preview");
    const sorted: Item[] = (await Promise.all(files.map(async (file) => ({ file, kind: await kindOf(file) })))).sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
    setItems(sorted);
    const batch = { ids: [] as string[], names: [] as string[] };
    const out: Item[] = [];
    for (const it of sorted) {
      let preview: FilePreview;
      if (it.file.size > MAX) preview = { name: it.file.name, kind: it.kind, label: "", total: 0, skipped: 0, ignored: [], a: 0, b: 0, error: "Over 4 MB: export fewer columns, or split it by year." };
      else {
        const fd = new FormData();
        fd.set("file", it.file); fd.set("crm", system); fd.set("batch", JSON.stringify(batch));
        try { preview = await previewCrmFile(fd); } catch { preview = { name: it.file.name, kind: it.kind, label: "", total: 0, skipped: 0, ignored: [], a: 0, b: 0, error: "Couldn't read this file." }; }
      }
      if (preview.ids) batch.ids.push(...preview.ids);
      if (preview.names) batch.names.push(...preview.names);
      out.push({ ...it, preview });
      setItems([...out, ...sorted.slice(out.length)]);
    }
    setBusy("");
  }

  async function importAll() {
    setBusy("import");
    const out = [...items];
    for (let i = 0; i < out.length; i++) {
      if (out[i].preview?.error) continue;
      const fd = new FormData();
      fd.set("file", out[i].file); fd.set("crm", crm);
      try { out[i] = { ...out[i], result: (await importCrm(undefined, fd)) ?? { error: "No result." } }; } catch { out[i] = { ...out[i], result: { error: "Something went wrong with this file. Nothing after it was imported." } }; setItems([...out]); break; }
      setItems([...out]);
      if (out[i].result?.error && out[i].kind === "constituents") break; // the rest depend on it
    }
    setBusy("");
    setDone(true);
  }

  const ready = items.length > 0 && items.every((i) => i.preview) && items.some((i) => !i.preview?.error);
  const noDonors = items.length > 0 && !items.some((i) => i.kind === "constituents");

  return (
    <div className="batch">
      <div className="batchpick">
        <label className="field"><span>Exported from</span>
          <select id="f_crm" value={crm} onChange={(e) => { setCrm(e.target.value); if (items.length) previewAll(items.map((i) => i.file), e.target.value); }}>{CRM_SYSTEMS.map((x) => <option key={x}>{x}</option>)}</select>
        </label>
        <label className="field"><span>CSV files (choose one or several)</span>
          <input ref={input} type="file" id="f_file" multiple accept=".csv,text/csv" onChange={(e) => { const f = [...(e.target.files ?? [])]; if (f.length) previewAll(f); }} disabled={busy !== ""} />
        </label>
      </div>

      {items.length > 0 && (
        <div className="batchplan" aria-live="polite">
          <h3>{done ? "Import finished" : "What will happen"}</h3>
          <p className="small muted">{done ? "Each file's result is below." : "Nothing is saved until you choose Import. Files are imported in this order, so donors exist before their gifts and reports."}</p>
          {noDonors && !done && <p className="small tierwarn inline">There&rsquo;s no constituents file in this batch. Gifts and reports will only attach to donors who are already here.</p>}
          <ol className="batchlist">
            {items.map((it, i) => (
              <li key={i} className={it.result?.error || it.preview?.error ? "bad" : it.result?.ok ? "good" : ""}>
                <div className="bhead"><b>{it.file.name}</b> <span className="pill">{it.preview?.label?.split(" (")[0] || it.kind}</span></div>
                {!it.preview ? <p className="small muted">Reading…</p> : !it.result ? (
                  <>
                    <p className="small">{plan(it.preview)}</p>
                    {it.preview.ignored.length > 0 && <p className="small muted">Columns not read: {it.preview.ignored.join(", ")}.</p>}
                  </>
                ) : <p className="small" role={it.result.error ? "alert" : undefined}>{it.result.error ?? it.result.ok}</p>}
              </li>
            ))}
          </ol>
          <div className="tools">
            {!done && <button type="button" className="btn" onClick={importAll} disabled={!ready || busy !== ""}>{busy === "import" ? "Importing…" : busy === "preview" ? "Reading files…" : `Import ${items.filter((i) => !i.preview?.error).length === 1 ? "this file" : `these ${items.filter((i) => !i.preview?.error).length} files`}`}</button>}
            <button type="button" className="btn ghost" disabled={busy !== ""} onClick={() => { setItems([]); setDone(false); if (input.current) input.current.value = ""; }}>{done ? "Import more files" : "Clear"}</button>
            {done && <a className="btn ghost" href="/pipeline">Go to the pipeline</a>}
          </div>
        </div>
      )}
    </div>
  );
}
