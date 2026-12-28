"use client";

import { useEffect, useRef, useState } from "react";
import type { DailyCall, DailyParticipant } from "@daily-co/daily-js";

type State = "joining" | "live" | "left" | "error" | "blocked";

/**
 * The video donor, full size. Joins the call as soon as the page opens (no
 * "ready to join?" screen): the donor fills the stage, you appear in a corner.
 * If the call can't load here, the standard call window is offered instead.
 */
export function VideoCall({ url, donor, you, role = "", mate = "", onShare }: { url: string; donor: string; you: string; role?: string; mate?: string; onShare?: () => Promise<void> }) {
  const stage = useRef<HTMLVideoElement>(null);
  const mateCam = useRef<HTMLVideoElement>(null);
  const mateVoice = useRef<HTMLAudioElement>(null);
  const [mateHere, setMateHere] = useState(false);
  const self = useRef<HTMLVideoElement>(null);
  const voice = useRef<HTMLAudioElement>(null);
  const call = useRef<DailyCall | null>(null);
  const [state, setState] = useState<State>("joining");
  const [donorHere, setDonorHere] = useState(false);
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [needTap, setNeedTap] = useState(false);
  const [classic, setClassic] = useState(false);
  const [slow, setSlow] = useState(false);
  const [level, setLevel] = useState(0);
  const [mics, setMics] = useState<{ id: string; label: string }[]>([]);
  const [mic, setMic] = useState("");
  const [quiet, setQuiet] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const [shareErr, setShareErr] = useState("");
  const shareRef = useRef(onShare);
  shareRef.current = onShare;
  const wasSharing = useRef(false);
  const heard = useRef(0);

  // Screen sharing needs a desktop browser: phones and tablets can't share their screen from a web page.
  useEffect(() => {
    const touch = typeof navigator !== "undefined" && /iPhone|iPad|Android/i.test(navigator.userAgent);
    setCanShare(Boolean(onShare) && !touch && typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getDisplayMedia));
  }, [onShare]);

  const toggleShare = () => {
    const co = call.current;
    if (!co) return;
    setShareErr("");
    if (sharing) { co.stopScreenShare(); return; }
    co.startScreenShare();
  };

  useEffect(() => {
    if (classic) return;
    let gone = false;
    let co: DailyCall | null = null;
    const attach = (el: HTMLMediaElement | null, track?: MediaStreamTrack | null) => {
      if (!el) return;
      const cur = (el.srcObject as MediaStream | null)?.getTracks()[0];
      if (!track) { el.srcObject = null; return; }
      if (cur?.id === track.id) return;
      el.srcObject = new MediaStream([track]);
      el.play().catch(() => { if (el === voice.current || el === mateVoice.current) setNeedTap(true); });
    };
    const sync = () => {
      if (!co || gone) return;
      const ps = Object.values(co.participants()) as DailyParticipant[];
      const local = ps.find((p) => p.local);
      // A colleague joins under their own name; everyone else on the call is the video donor.
      const isMate = (p: DailyParticipant) => Boolean(mate) && p.user_name === mate;
      const remote = ps.find((p) => !p.local && !isMate(p));
      const colleague = ps.find((p) => !p.local && isMate(p));
      attach(self.current, local?.tracks.video.persistentTrack);
      attach(stage.current, remote?.tracks.video.persistentTrack);
      attach(voice.current, remote?.tracks.audio.persistentTrack);
      attach(mateCam.current, colleague?.tracks.video.persistentTrack);
      attach(mateVoice.current, colleague?.tracks.audio.persistentTrack);
      setMateHere(Boolean(colleague));
      setDonorHere(Boolean(remote?.tracks.video.persistentTrack));
      if (local) { setMuted(!local.audio); setCamOff(!local.video); setSharing(Boolean(local.screen));
        // Count a share once it has actually started (not when the picker was cancelled).
        if (local.screen && !wasSharing.current) shareRef.current?.().catch(() => {});
        wasSharing.current = Boolean(local.screen);
      }
    };
    (async () => {
      try {
        const Daily = (await import("@daily-co/daily-js")).default;
        if (gone) return;
        co = Daily.getCallInstance() ?? Daily.createCallObject({ subscribeToTracksAutomatically: true });
        call.current = co;
        for (const ev of ["participant-joined", "participant-updated", "participant-left", "track-started", "track-stopped", "joined-meeting"] as const) co.on(ev, sync);
        co.on("left-meeting", () => !gone && setState("left"));
        co.on("error", () => !gone && setState("error"));
        co.on("camera-error", () => !gone && setState("blocked"));
        co.on("nonfatal-error", (e) => { if (!gone && /screen/i.test(String(e?.type ?? ""))) setShareErr("Screen sharing didn't start. Allow screen recording for your browser (on a Mac: System Settings, Privacy & Security, Screen Recording), then try again."); });
        // Joining includes the browser's camera and microphone prompt, so a slow join isn't a failure: offer the standard window, keep trying.
        const t = setTimeout(() => !gone && setSlow(true), 12_000);
        await co.join({ url, userName: you, startAudioOff: false, startVideoOff: false }).finally(() => clearTimeout(t));
        if (gone) return;
        setState("live");
        sync();
        // Show the person that their voice is reaching the call, and let them pick the right microphone.
        heard.current = Date.now();
        co.on("local-audio-level", (e) => {
          const v = e?.audioLevel ?? 0;
          setLevel(v);
          if (v > 0.02) heard.current = Date.now();
        });
        co.startLocalAudioLevelObserver(150).catch(() => {});
        const listMics = async () => {
          if (!co) return;
          const { devices } = await co.enumerateDevices();
          setMics(devices.filter((d) => d.kind === "audioinput" && d.deviceId).map((d, i) => ({ id: d.deviceId, label: d.label || `Microphone ${i + 1}` })));
          const cur = (await co.getInputDevices()).mic as { deviceId?: string };
          setMic(cur?.deviceId ?? "");
        };
        listMics().catch(() => {});
        navigator.mediaDevices?.addEventListener?.("devicechange", () => { listMics().catch(() => {}); });
      } catch {
        if (!gone) setState("error");
      }
    })();
    return () => {
      gone = true;
      const c = co;
      call.current = null;
      if (c) c.leave().catch(() => {}).finally(() => c.destroy().catch(() => {}));
    };
  }, [url, you, mate, classic]);

  // No sound from the microphone for 10 seconds while unmuted: say so, with what to try.
  useEffect(() => {
    if (state !== "live" || muted) { setQuiet(false); return; }
    const t = setInterval(() => setQuiet(Date.now() - heard.current > 10_000), 1000);
    return () => clearInterval(t);
  }, [state, muted]);

  const pickMic = (id: string) => {
    setMic(id);
    heard.current = Date.now();
    call.current?.setInputDevicesAsync({ audioDeviceId: id }).catch(() => {});
  };

  if (classic) {
    return (
      <div className="vstage classic">
        <iframe src={url} title={`Video meeting with ${donor}`} allow="camera; microphone; autoplay; fullscreen; display-capture" />
      </div>
    );
  }

  return (
    <div className="vstage">
      <video ref={stage} className="vdonor" autoPlay playsInline aria-label={`${donor} on video`} />
      <audio ref={voice} autoPlay />
      <video ref={self} className="vself" autoPlay playsInline muted aria-label="You" hidden={camOff} />
      <audio ref={mateVoice} autoPlay />
      {mate && (
        <div className="vmate" hidden={!mateHere}>
          <video ref={mateCam} autoPlay playsInline aria-label={mate} />
          <span>{mate.split(" ")[0]}</span>
        </div>
      )}
      {(!donorHere || state !== "live") && (
        <div className="vwait" role="status">
          {state === "error" ? (
            <>
              <p>The video couldn&apos;t connect in this view.</p>
              <button type="button" className="btn sm" onClick={() => setClassic(true)}>Open the standard call window</button>
            </>
          ) : state === "blocked" ? (
            <>
              <p>Your browser blocked the camera or microphone. Allow both (the camera icon in the address bar), then reload this page.</p>
              <button type="button" className="linkbtn small" onClick={() => setClassic(true)}>Or use the standard call window</button>
            </>
          ) : state === "left" ? (
            <p>The call has ended. End the meeting below for your debrief.</p>
          ) : (
            <>
              <p>{state === "joining" ? (slow ? "Still connecting. If your browser is asking for your camera and microphone, click Allow." : "Connecting your camera and microphone…") : `${donor} is joining…`}</p>
              {(slow || state === "live") && <button type="button" className="linkbtn small" onClick={() => setClassic(true)}>Having trouble? Use the standard call window</button>}
            </>
          )}
        </div>
      )}
      {needTap && (
        <button type="button" className="btn sm vtap" onClick={() => { voice.current?.play().catch(() => {}); mateVoice.current?.play().catch(() => {}); stage.current?.play().catch(() => {}); setNeedTap(false); }}>
          Tap to hear {donor.split(" ")[0]}
        </button>
      )}
      {donorHere && (
        <div className="vname"><b>{donor}</b>{role && <span>{role}</span>}</div>
      )}
      {state === "live" && quiet && (
        <div className="vquiet" role="alert">
          <b>We aren&apos;t picking up your voice.</b> Check that the right microphone is selected below, that your computer&apos;s microphone isn&apos;t muted, and that no other app (Zoom, Teams) is using it. Headphones help the donor hear you clearly.
        </div>
      )}
      {state === "live" && sharing && (
        <div className="vshare" role="status"><b>You&apos;re sharing your screen.</b> {donor.split(" ")[0]} can see it. Say what you&apos;re showing, then ask what they think.</div>
      )}
      {shareErr && <div className="vquiet" role="alert">{shareErr}</div>}
      {state === "live" && (
        <div className="vctl">
          <span className={"vmeter" + (muted ? " off" : "")} title={muted ? "Your microphone is muted" : "Your microphone level"} aria-hidden="true">
            {[0.02, 0.06, 0.12, 0.2, 0.3].map((th) => <i key={th} className={!muted && level > th ? "on" : ""} />)}
          </span>
          {mics.length > 1 && (
            <select className="vmic" value={mic} onChange={(e) => pickMic(e.target.value)} aria-label="Microphone">
              {mics.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          )}
          <button type="button" className={"btn sm" + (muted ? "" : " ghost")} aria-pressed={muted} onClick={() => call.current?.setLocalAudio(muted)}>
            {muted ? "Unmute" : "Mute"}
          </button>
          <button type="button" className={"btn sm" + (camOff ? "" : " ghost")} aria-pressed={camOff} onClick={() => call.current?.setLocalVideo(camOff)}>
            {camOff ? "Camera on" : "Camera off"}
          </button>
          {canShare && (
            <button type="button" className={"btn sm" + (sharing ? "" : " ghost")} aria-pressed={sharing} onClick={toggleShare} title="Show a rendering, pledge form or proposal">
              {sharing ? "Stop sharing" : "Share screen"}
            </button>
          )}
          <button type="button" className="btn sm ghost" onClick={() => { if (!document.fullscreenElement) stage.current?.parentElement?.requestFullscreen?.().catch(() => {}); else document.exitFullscreen().catch(() => {}); }}>
            Full screen
          </button>
        </div>
      )}
    </div>
  );
}
