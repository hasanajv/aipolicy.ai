import { acquireFolderLock } from './src/db-pglite.js';
import { execSync } from 'node:child_process';
const [src, dst] = process.argv.slice(2);
for (let i = 0; i < 60; i++) {
  let release: (() => void) | null = null;
  try { release = acquireFolderLock(src); } catch (e: any) { if (e.code === 'pglite_locked') { console.log('lock held, waiting'); await new Promise((r) => setTimeout(r, 20000)); continue; } throw e; }
  try { execSync(`rm -rf '${dst}' && cp -r '${src}' '${dst}' && rm -f '${dst}/.aipolicy.lock'`); console.log('copied'); } finally { release(); }
  process.exit(0);
}
process.exit(9);
