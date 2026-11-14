// The website build must not ship the app-only screens (/app/...).
import fs from 'node:fs';
const dir = new URL('../dist/app/', import.meta.url);
fs.rmSync(dir, { recursive: true, force: true });
console.log('✓ app-only screens removed from the website build');
