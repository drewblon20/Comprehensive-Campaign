"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { DailyCall, DailyParticipant } from "@daily-co/daily-js";
import { finishCall, hangUp } from "@/app/call-actions";

type Said = { role: "you" | "donor"; text: string; t?: number };
type Phase = "ready" | "ringing" | "live" | "tone" | "ending" | "error" | "blocked";

/**
 * A practice phone call. Tap Call: the phone rings (two to four rings), then whoever
 * answers picks up. Voice only. A cue at four minutes, and the call ends at five.
 * Voicemail: the greeting plays, then a tone, then 30 seconds for your message.
 */
export function PhoneCall({ id, url, calling, answeredBy, voicemail, minutes, vmSeconds, rings }: { id: string; url: string; calling: string; answeredBy: string; voicemail: boolean; minutes: number; vmSeconds: number; rings: number }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("ready");
  const [secs, setSecs] = useState(0);
  const [left, setLeft] = useState(vmSeconds);
  const [muted, setMuted] = useState(false);
  const [needTap, setNeedTap] = useState(false);
  const voice = useRef<HTMLAudioElement>(null);
  const call = useRef<DailyCall | null>(null);
  const ctx = useRef<AudioContext | null>(null);
  const ringing = useRef<{ stop: () => void } | null>(null);
  const answeredAt = useRef(0);
  const toneAt = useRef(0);
  const said = useRef<Said[]>([]);
  const done = useRef(false);
  /** The other side said goodbye: the call ends when they finish speaking. */
  const theyHungUp = useRef(false);
  const [gone, setGone] = useState(false);

  // The ringback tone (440 + 480 Hz, two seconds on, three off), made in the browser.
  const ring = () => {
    const ac = ctx.current!;
    const out = ac.createGain();
    out.gain.value = 0;
    out.connect(ac.destination);
    for (const f of [440, 480]) {
      const o = ac.createOscillator();
      o.frequency.value = f;
      o.connect(out);
      o.start();
    }
    let n = 0;
    const cycle = () => {
      const t = ac.currentTime;
      out.gain.setValueAtTime(0.08, t);
      out.gain.setValueAtTime(0, t + 2);
      n++;
    };
    cycle();
    const timer = setInterval(cycle, 5000);
    return { stop: () => { clearInterval(timer); out.gain.cancelScheduledValues(0); out.gain.value = 0; out.disconnect(); }, count: () => n };
  };
  const beep = () => {
    const ac = ctx.current;
    if (!ac) return;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.frequency.value = 1000;
    g.gain.value = 0.12;
    o.connect(g).connect(ac.destination);
    o.start();
    o.stop(ac.currentTime + 0.45);
  };

  // The click of the other end hanging up.
  const click = () => {
    const ac = ctx.current;
    if (!ac) return;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = "square";
    o.frequency.value = 180;
    g.gain.setValueAtTime(0.1, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.12);
    o.connect(g).connect(ac.destination);
    o.start();
    o.stop(ac.currentTime + 0.15);
  };

  const finish = async () => {
    if (done.current) return;
    done.current = true;
    setPhase("ending");
    ringing.current?.stop();
    const c = call.current;
    call.current = null;
    if (c) await c.leave().catch(() => {}).finally(() => c.destroy().catch(() => {}));
    const lines = voicemail ? said.current.filter((l) => l.role === "you" && (l.t ?? 0) >= (toneAt.current - answeredAt.current) / 1000 - 1) : said.current;
    if (theyHungUp.current) click();
    const seconds = voicemail && toneAt.current ? (Date.now() - toneAt.current) / 1000 : answeredAt.current ? (Date.now() - answeredAt.current) / 1000 : 0;
    let r = await hangUp(id, lines, seconds, theyHungUp.current).catch(() => ({ done: false }));
    while (!r.done) {
      await new Promise((ok) => setTimeout(ok, 5000));
      r = await finishCall(id).catch(() => ({ done: false }));
    }
    router.refresh();
  };

  const dial = async () => {
    try {
      // Ask for the microphone first, so the prompt doesn't interrupt the ringing.
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      mic.getTracks().forEach((t) => t.stop());
    } catch {
      setPhase("blocked");
      return;
    }
    ctx.current = new AudioContext();
    await ctx.current.resume().catch(() => {});
    setPhase("ringing");
    const r = ring();
    ringing.current = r;
    // Let it ring the chosen number of times before connecting.
    await new Promise((ok) => setTimeout(ok, Math.max(1, rings - 1) * 5000));
    try {
      const Daily = (await import("@daily-co/daily-js")).default;
      const co = Daily.getCallInstance() ?? Daily.createCallObject({ subscribeToTracksAutomatically: true });
      call.current = co;
      let picked = false;
      const pickUp = () => {
        if (picked) return;
        picked = true;
        r.stop();
        answeredAt.current = Date.now();
        setPhase("live");
        if (voicemail) {
          // The greeting plays; the tone follows when it ends (or after 12 seconds at most).
          const fallback = setTimeout(startTone, 12_000);
          co.on("app-message", (e) => { if ((e?.data as { event_type?: string })?.event_type === "conversation.replica.stopped_speaking") { clearTimeout(fallback); startTone(); } });
        }
      };
      let toned = false;
      const startTone = () => {
        if (toned) return;
        toned = true;
        beep();
        toneAt.current = Date.now() + 500;
        // Nobody answers a voicemail: silence the line after the greeting.
        if (voice.current) voice.current.muted = true;
        setPhase("tone");
      };
      const sync = () => {
        const ps = Object.values(co.participants()) as DailyParticipant[];
        const remote = ps.find((p) => !p.local);
        const track = remote?.tracks.audio.persistentTrack;
        if (track && voice.current) {
          const cur = (voice.current.srcObject as MediaStream | null)?.getTracks()[0];
          if (cur?.id !== track.id) {
            voice.current.srcObject = new MediaStream([track]);
            voice.current.play().catch(() => setNeedTap(true));
          }
          pickUp();
        }
        const local = ps.find((p) => p.local);
        if (local) setMuted(!local.audio);
      };
      for (const ev of ["participant-joined", "participant-updated", "track-started", "joined-meeting"] as const) co.on(ev, sync);
      co.on("app-message", (e) => {
        const d = e?.data as { event_type?: string; properties?: { role?: string; speech?: string } } | undefined;
        if (!voicemail && theyHungUp.current && d?.event_type === "conversation.replica.stopped_speaking") {
          setTimeout(() => void finish(), 700);
          return;
        }
        if (d?.event_type !== "conversation.utterance" || !d.properties?.speech?.trim()) return;
        const t = answeredAt.current ? (Date.now() - answeredAt.current) / 1000 : 0;
        // Whoever answered said goodbye: they're ending the call (it closes when they stop talking, or in 8 seconds).
        if (!voicemail && d.properties.role !== "user" && /\b(good ?bye|bye now)\b/i.test(d.properties.speech) && !theyHungUp.current) {
          theyHungUp.current = true;
          setGone(true);
          setTimeout(() => void finish(), 8000);
        }
        said.current.push({ role: d.properties.role === "user" ? "you" : "donor", text: d.properties.speech.trim(), t: Math.max(0, t - Math.min(20, d.properties.speech.split(/\s+/).length / 2.5)) });
      });
      co.on("left-meeting", () => { void finish(); });
      co.on("error", () => { if (!done.current) setPhase("error"); });
      await co.join({ url, userName: "Caller", startAudioOff: false, startVideoOff: true });
      sync();
      // No one on the line after 25 seconds: say so.
      setTimeout(() => { if (!picked && !done.current) setPhase("error"); }, 25_000);
    } catch {
      r.stop();
      setPhase("error");
    }
  };

  // The clock: a cue a minute before the end, and the call ends at the limit.
  useEffect(() => {
    if (phase !== "live" && phase !== "tone") return;
    const t = setInterval(() => {
      const s = Math.floor((Date.now() - answeredAt.current) / 1000);
      setSecs(s);
      if (phase === "tone") {
        const l = Math.max(0, vmSeconds - Math.floor((Date.now() - toneAt.current) / 1000));
        setLeft(l);
        if (l <= 0) void finish();
      } else if (s >= minutes * 60) void finish();
    }, 500);
    return () => clearInterval(t);
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => { ringing.current?.stop(); const c = call.current; if (c) c.leave().catch(() => {}).finally(() => c.destroy().catch(() => {})); ctx.current?.close().catch(() => {}); }, []);

  const clock = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
  const lastMinute = phase === "live" && secs >= (minutes - 1) * 60;

  return (
    <div className={`phone ${phase}`}>
      <audio ref={voice} autoPlay />
      <div className="phone-who">
        <div className="phone-avatar" aria-hidden="true">{(phase === "live" || phase === "tone" ? answeredBy : calling).split(" ").map((w) => w[0]).slice(0, 2).join("")}</div>
        <b>{phase === "live" || phase === "tone" ? answeredBy : calling}</b>
        <span className="phone-status" role="status">
          {phase === "ready" ? "Ready when you are" : phase === "ringing" ? "Ringing…" : phase === "live" ? clock : phase === "tone" ? `Leave your message: ${left}s` : phase === "ending" ? (gone ? "They hung up. Scoring your call…" : "Call ended. Scoring your call…") : phase === "blocked" ? "Microphone blocked" : "The call didn't connect"}
        </span>
      </div>
      {lastMinute && <p className="phone-cue" role="alert">About a minute left. Time to ask for the visit and confirm it.</p>}
      {needTap && <button type="button" className="btn sm" onClick={() => { voice.current?.play().catch(() => {}); setNeedTap(false); }}>Tap to hear the call</button>}
      {phase === "blocked" && <p className="small">Your browser blocked the microphone. Allow it (the icon in the address bar), then reload this page.</p>}
      {phase === "error" && <p className="small">The call couldn&apos;t connect. Check your internet connection and microphone, then start a new call.</p>}
      {(phase === "ready" || phase === "ringing" || phase === "live") && !voicemail && (
        <details className="phone-cheat" open={phase !== "live"}>
          <summary>Your game plan</summary>
          <ol>
            <li>Name, school and why you&apos;re calling, in the first 20 seconds.</li>
            <li>&ldquo;Is now a good time for two minutes?&rdquo;</li>
            <li>One question about them, then listen.</li>
            <li>Brush-off? &ldquo;That&apos;s fair&rdquo;, answer in a sentence, back to the visit.</li>
            <li>Ask for 20 minutes with two specific times. Confirm it back.</li>
          </ol>
          <p>Stumble, ramble or push and they may hang up.</p>
        </details>
      )}
      <div className="phone-keys">
        {phase === "ready" && <button type="button" className="phone-dial" onClick={() => void dial()} aria-label={`Call ${calling}`}>Call</button>}
        {phase === "error" && <button type="button" className="phone-end" onClick={() => void finish()}>Hang up</button>}
        {(phase === "ringing" || phase === "live" || phase === "tone") && (
          <>
            {phase !== "ringing" && <button type="button" className={"btn sm" + (muted ? "" : " ghost")} aria-pressed={muted} onClick={() => call.current?.setLocalAudio(muted)}>{muted ? "Unmute" : "Mute"}</button>}
            <button type="button" className="phone-end" onClick={() => void finish()} aria-label="Hang up">Hang up</button>
          </>
        )}
      </div>
    </div>
  );
}
