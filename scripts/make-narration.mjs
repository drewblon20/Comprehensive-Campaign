// Records the module-intro narration with ElevenLabs, one mp3 per slide.
//
//   ELEVENLABS_API_KEY=... ELEVENLABS_VOICE_ID=... node scripts/make-narration.mjs [first] [last]
//
// The key needs the "Text to speech" permission. Files go to
// public/audio/modules/module-XX/slide-N.mp3 and the finished modules are listed in
// src/lib/narration-audio.json, which switches the player from the browser voice to
// the recordings. Modules already recorded with the same voice are skipped, so it is
// safe to re-run after an interruption. About 2,200 characters per module.
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const key = process.env.ELEVENLABS_API_KEY;
const voice = process.env.ELEVENLABS_VOICE_ID;
const model = process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2";
if (!key || !voice) {
  console.error("Set ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID.");
  process.exit(1);
}
const [first = 1, last = 31] = process.argv.slice(2).map(Number);
const manifestPath = path.join(root, "src/lib/narration-audio.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
if (manifest.voice && manifest.voice !== voice) manifest.modules = []; // a new voice re-records everything
manifest.voice = voice;

let chars = 0;
for (let n = first; n <= last; n++) {
  if (manifest.modules.includes(n)) { console.log(`module ${n}: already recorded`); continue; }
  const nar = JSON.parse(fs.readFileSync(path.join(root, `prisma/academy/narration/module-${String(n).padStart(2, "0")}.json`), "utf8"));
  const dir = path.join(root, `public/audio/modules/module-${String(n).padStart(2, "0")}`);
  fs.mkdirSync(dir, { recursive: true });
  let prev = "";
  for (const [i, s] of nar.slides.entries()) {
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_64`, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
      // previous_text keeps the voice's pace and tone continuous across slides.
      body: JSON.stringify({ text: s.narration, model_id: model, previous_text: prev || undefined, voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.15 } }),
    });
    if (!res.ok) {
      console.error(`module ${n} slide ${i + 1}: ${res.status} ${await res.text()}`);
      fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 1) + "\n");
      process.exit(1);
    }
    fs.writeFileSync(path.join(dir, `slide-${i + 1}.mp3`), Buffer.from(await res.arrayBuffer()));
    chars += s.narration.length;
    prev = s.narration;
  }
  manifest.modules = [...new Set([...manifest.modules, n])].sort((a, b) => a - b);
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 1) + "\n");
  console.log(`module ${n}: ${nar.slides.length} slides recorded`);
}
console.log(`Done. ${chars.toLocaleString("en-US")} characters sent.`);
