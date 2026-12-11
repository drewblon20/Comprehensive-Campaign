"use client";

import { useEffect, useRef, useState } from "react";
import type { DailyCall, DailyParticipant } from "@daily-co/daily-js";

type State = "joining" | "live" | "left" | "error" | "blocked";

/**
 * The video donor, full size. Joins the call as soon as the page opens (no
 * "ready to join?" screen): the donor fills the stage, you appear in a corner.
 * If the call can't load here, the standard call window is offered instead.
 */
export function VideoCall({ url, donor, you }: { url: string; donor: string; you: string }) {
  const stage = useRef<HTMLVideoElement>(null);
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
      el.play().catch(() => { if (el === voice.current) setNeedTap(true); });
    };
    const sync = () => {
      if (!co || gone) return;
      const ps = Object.values(co.participants()) as DailyParticipant[];
      const local = ps.find((p) => p.local);
      const remote = ps.find((p) => !p.local);
      attach(self.current, local?.tracks.video.persistentTrack);
      attach(stage.current, remote?.tracks.video.persistentTrack);
      attach(voice.current, remote?.tracks.audio.persistentTrack);
      setDonorHere(Boolean(remote?.tracks.video.persistentTrack));
      if (local) { setMuted(!local.audio); setCamOff(!local.video); }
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
        // Joining includes the browser's camera and microphone prompt, so a slow join isn't a failure: offer the standard window, keep trying.
        const t = setTimeout(() => !gone && setSlow(true), 12_000);
        await co.join({ url, userName: you }).finally(() => clearTimeout(t));
        if (!gone) { setState("live"); sync(); }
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
  }, [url, you, classic]);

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
        <button type="button" className="btn sm vtap" onClick={() => { voice.current?.play().catch(() => {}); stage.current?.play().catch(() => {}); setNeedTap(false); }}>
          Tap to hear {donor.split(" ")[0]}
        </button>
      )}
      {state === "live" && (
        <div className="vctl">
          <button type="button" className={"btn sm" + (muted ? "" : " ghost")} aria-pressed={muted} onClick={() => call.current?.setLocalAudio(muted)}>
            {muted ? "Unmute" : "Mute"}
          </button>
          <button type="button" className={"btn sm" + (camOff ? "" : " ghost")} aria-pressed={camOff} onClick={() => call.current?.setLocalVideo(camOff)}>
            {camOff ? "Camera on" : "Camera off"}
          </button>
          <button type="button" className="btn sm ghost" onClick={() => { if (!document.fullscreenElement) stage.current?.parentElement?.requestFullscreen?.().catch(() => {}); else document.exitFullscreen().catch(() => {}); }}>
            Full screen
          </button>
        </div>
      )}
    </div>
  );
}
