// Renders intro-v3.html deterministically: every frame is window.seek(t) (Playwright; ffmpeg joins the frames).
//   node render.cjs frames <pre|launch> <main|short> <land|vert> <outDir> [part i/n]   JPEG frames f%05d.jpg (30 fps)
//   node render.cjs check  <pre|launch> <main|short> <land|vert> <outDir>              check report + one labelled still
//        per beat (b%02d-<id>.jpg, the middle of the beat) for the contact sheet; writes <outDir>/../film-<v>-<cut>.json
// Called by ../render-all.sh; see SCENES.md.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
(async () => {
  const [mode = 'frames', variant = 'pre', cut = 'main', orient = 'land', out = 'build/frames', part = '0/1'] = process.argv.slice(2);
  const [pi, pn] = part.split('/').map(Number);
  const W = orient === 'vert' ? 1080 : 1920, H = orient === 'vert' ? 1920 : 1080;
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ['--font-render-hinting=none', '--disable-lcd-text', '--force-color-profile=srgb'] });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => { console.error('PAGE ERROR', e.message); process.exitCode = 1; });
  const q = `?v=${variant}&cut=${cut}&o=${orient}` + (mode === 'check' ? '&check=1&label=1' : '');
  await page.goto('file://' + path.resolve(__dirname, 'intro-v3.html') + q);
  await page.waitForFunction('window.READY === true', null, { timeout: 120000 });
  const film = await page.evaluate('window.FILM');
  if (mode === 'check') {
    const rep = await page.evaluate('window.CHECK');
    fs.writeFileSync(path.join(out, '..', `film-${variant}-${cut}${orient === 'vert' ? '-vert' : ''}.json`), JSON.stringify(film, null, 1));
    fs.writeFileSync(path.join(out, `check-${variant}-${cut}-${orient}.json`), JSON.stringify(rep, null, 1));
    for (const [k, b] of rep.beats.entries()) {
      await page.evaluate(([id, t]) => { window.labelBeat(id); window.seek(t); }, [b.id, b.mid]);
      await page.screenshot({ path: path.join(out, `b${String(k).padStart(2, '0')}-${b.id}.jpg`), type: 'jpeg', quality: 85 });
    }
    console.log(`check ${variant} ${cut} ${orient}: ${rep.beats.length} beats, ${rep.problems.length} problems, ${rep.total} s`);
  } else {
    const n = Math.round(film.total * film.fps);
    const lo = Math.floor(n * pi / pn), hi = Math.floor(n * (pi + 1) / pn);
    for (let f = lo; f < hi; f++) {
      await page.evaluate((t) => window.seek(t), f / film.fps);
      await page.screenshot({ path: path.join(out, `f${String(f).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 95 });
    }
    console.log(`frames ${variant} ${cut} ${orient} part ${part}: ${hi - lo} of ${n}`);
  }
  await browser.close();
})();
