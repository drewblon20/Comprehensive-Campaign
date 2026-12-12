"use client";

import { firstName } from "@/lib/format";
import { useEffect, useRef, useState } from "react";
import { simLines, simSay } from "@/app/sim-actions";
import { useRouter } from "next/navigation";
import { speakerName as speaker, type Line } from "@/lib/simulator";

type Rec = { start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; lang: string; interimResults: boolean };

/** The conversation: type or speak; the donor can answer aloud with the browser's voice. */
export function Chat({ id, donor, initial, initialOver = false, me = "", team = false, live = false }: { id: string; donor: string; initial: Line[]; initialOver?: boolean; me?: string; team?: boolean; live?: boolean }) {
  const router = useRouter();
  const [over, setOver] = useState(initialOver);
  const [lines, setLines] = useState<Line[]>(initial);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [voice, setVoice] = useState(false);
  const [listening, setListening] = useState(false);
  const [canListen, setCanListen] = useState(false);
  const rec = useRef<Rec | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const couple = donor.includes(" and ");
  const first = couple ? donor.replace(/ \S+$/, "") : firstName(donor);

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
    setCanListen(Boolean(w.SpeechRecognition ?? w.webkitSpeechRecognition));
  }, []);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [lines]);

  // Two professionals: pick up what the colleague and the donor said, and follow the meeting if it ends or moves to video.
  const busyRef = useRef(false);
  busyRef.current = busy;
  useEffect(() => {
    if (!team) return;
    const t = setInterval(async () => {
      if (busyRef.current || document.hidden) return;
      const r = await simLines(id).catch(() => null);
      if (!r || busyRef.current) return;
      if (r.ended || r.video !== live) { router.refresh(); return; }
      setLines((cur) => (r.lines.length !== cur.length ? r.lines : cur));
      if (r.lines.some((l) => l.role === "donor" && l.text.endsWith("(The donor has ended the meeting.)"))) setOver(true);
    }, 2500);
    return () => clearInterval(t);
  }, [team, id, router, live]);

  const speak = (t: string) => {
    if (!voice || !("speechSynthesis" in window)) return;
    const u = new SpeechSynthesisUtterance(t);
    u.rate = 1;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  };

  const send = async (said: string) => {
    if (!said.trim() || busy || over) return;
    setBusy(true);
    setErr("");
    setLines((l) => [...l, { role: "you", text: said.trim(), by: me || undefined }]);
    setText("");
    const r = await simSay(id, said);
    setBusy(false);
    if (r.over) setOver(true);
    if (r.error) {
      setErr(r.error);
      setLines((l) => l.slice(0, -1));
      setText(said);
      return;
    }
    if (r.lines) setLines(r.lines);
    else setLines((l) => [...l, { role: "donor", text: r.reply! }]);
    speak(r.reply!);
  };

  const listen = () => {
    const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
    const R = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!R) return;
    if (listening) { rec.current?.stop(); return; }
    const r = new R();
    r.lang = "en-US";
    r.interimResults = false;
    r.onresult = (e) => {
      const said = Array.from(e.results).map((x) => x[0].transcript).join(" ");
      setText((t) => (t ? t + " " : "") + said);
    };
    r.onend = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  };

  return (
    <div className="panel">
      <div className="chatlog" aria-live="polite">
        {!lines.length && <p className="muted small">You&apos;ve just sat down with {donor}. Open the conversation.</p>}
        {lines.map((l, i) => <p key={i} className={"bubble " + l.role + (l.role === "you" && l.by && l.by !== me ? " mate" : "")}><b>{speaker(l, donor, me)}:</b> {l.text}</p>)}
        {busy && <p className="bubble donor muted">{first} {couple ? "are" : "is"} thinking…</p>}
        <div ref={end} />
      </div>
      {over ? (
        <p className="msg err" role="status">{couple ? "They have" : `${first} has`} ended the meeting. End it below to see your feedback, or start a new practice meeting.</p>
      ) : (
      <form className="chatbar" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
        <label className="sr" htmlFor="say">What you say</label>
        <textarea id="say" rows={2} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(text); } }} placeholder={`Say something to ${first}…`} />
        <div className="tools">
          {canListen && <button type="button" className={"btn ghost sm" + (listening ? " on" : "")} onClick={listen} aria-pressed={listening}>{listening ? "■ Stop" : "🎙 Speak"}</button>}
          <label className="small"><input type="checkbox" checked={voice} onChange={(e) => setVoice(e.target.checked)} /> Donor speaks aloud</label>
          <button type="submit" className="btn sm" disabled={busy || !text.trim()}>Send</button>
        </div>
      </form>
      )}
      {err && !over && <p className="msg err" role="alert">{err}</p>}
    </div>
  );
}
