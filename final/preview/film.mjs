// The film in the bundle: one file (the 720p cut) with its poster and captions, addressed relative to the page.
import fs from 'node:fs'; import path from 'node:path';
const OUT = process.argv[2];
const files = [...fs.readdirSync(OUT).filter((f) => f.endsWith('.html')).map((f) => path.join(OUT, f)), ...fs.readdirSync(path.join(OUT, 'assets')).filter((f) => f.endsWith('.js')).map((f) => path.join(OUT, 'assets', f))];
let n = 0;
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  const t = s.replace(/\/?video\/aipolicy-intro(-60s)?\.(mp4|webm)/g, 'video/aipolicy-intro-720p.mp4').replace(/\/?video\/aipolicy-intro-60s\.en\.vtt/g, 'video/aipolicy-intro.en.vtt')
    .replace(/\/video\/aipolicy-intro-(720p\.mp4|poster\.jpg)/g, 'video/aipolicy-intro-$1').replace(/\/video\/aipolicy-intro\.en\.vtt/g, 'video/aipolicy-intro.en.vtt')
    .replace(/\/video\/aipolicy-intro-loop\.mp4/g, 'video/aipolicy-intro-loop.mp4');   // the silent hero loop (2 Dec 2026)
  if (t !== s) { fs.writeFileSync(f, t); n++; }
}
console.log(`film: ${n} files point to video/aipolicy-intro-720p.mp4`);
