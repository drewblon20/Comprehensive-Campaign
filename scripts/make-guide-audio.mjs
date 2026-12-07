// Adds a spoken narration track to the platform guide video with ElevenLabs.
//
//   ELEVENLABS_API_KEY=... ELEVENLABS_VOICE_ID=... node scripts/make-guide-audio.mjs
//
// Needs ffmpeg and a key with the "Text to speech" permission. Each caption in
// src/lib/guide-timing.json is spoken and placed at the moment it appears on screen,
// then mixed into public/video/guide.mp4 (the silent original is kept as guide-silent.mp4).
// About 15,000 characters in all.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const key = process.env.ELEVENLABS_API_KEY, voice = process.env.ELEVENLABS_VOICE_ID;
if (!key || !voice) { console.error("Set ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID."); process.exit(1); }
const { cues } = JSON.parse(fs.readFileSync(path.join(root, "src/lib/guide-timing.json"), "utf8"));
const tmp = fs.mkdtempSync(path.join(root, ".guide-audio-"));
const video = path.join(root, "public/video/guide.mp4"), silent = path.join(root, "public/video/guide-silent.mp4");
if (!fs.existsSync(silent)) fs.copyFileSync(video, silent);

let prev = "";
for (const [i, c] of cues.entries()) {
  const out = path.join(tmp, `c${i}.mp3`);
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_64`, {
    method: "POST",
    headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({ text: c.text, model_id: process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2", previous_text: prev || undefined }),
  });
  if (!res.ok) { console.error(`caption ${i + 1}: ${res.status} ${await res.text()}`); process.exit(1); }
  fs.writeFileSync(out, Buffer.from(await res.arrayBuffer()));
  prev = c.text;
  if (i % 20 === 0) console.log(`${i + 1} of ${cues.length}`);
}
// Place every clip at its caption's start time and mix them into one track.
const inputs = cues.flatMap((_, i) => ["-i", path.join(tmp, `c${i}.mp3`)]);
const filters = cues.map((c, i) => `[${i + 1}:a]adelay=${Math.round(c.start * 1000)}|${Math.round(c.start * 1000)}[a${i}]`).join(";");
const mix = `${filters};${cues.map((_, i) => `[a${i}]`).join("")}amix=inputs=${cues.length}:normalize=0[aout]`;
fs.writeFileSync(path.join(tmp, "filter.txt"), mix);
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", silent, ...inputs, "-filter_complex_script", path.join(tmp, "filter.txt"), "-map", "0:v", "-map", "[aout]", "-c:v", "copy", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", video], { stdio: "inherit" });
fs.rmSync(tmp, { recursive: true, force: true });
console.log("Narration added to public/video/guide.mp4");
