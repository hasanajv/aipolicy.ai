// Writes every non-ASCII character in the built JavaScript as a \u escape (identical meaning in JavaScript),
// so the files survive hosts and tools that re-encode text. Run after `vite build`.
import fs from 'node:fs';
import path from 'node:path';
const dir = path.resolve(process.argv[2] ?? 'dist', 'assets');
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.js'))) {
  const p = path.join(dir, f), s = fs.readFileSync(p, 'utf8');
  const out = s.replace(/[^\x00-\x7F]/g, (c) => [...c].map(() => '').join('') || c).replace(/[\u0080-￿]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  if (out !== s) fs.writeFileSync(p, out);
}
console.log('✓ built JavaScript is ASCII-only');
