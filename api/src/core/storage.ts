// The application storage root (env HUB_STORAGE_DIR, default api/storage/, git-ignored; a named volume in the
// deployment). Sub-roots: raw/ (content-addressed source documents, M4.4), text/ (extracted text), evidence/ (texts read
// by the verification engine), archive/ (Data & Verification Archive), incident-map/, register/ … Moved here from
// intel/archive.ts in M4.4 (unchanged) so that shared modules can use it; archive.ts re-exports it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_ROOT = fileURLToPath(new URL('../../storage', import.meta.url));

/** The storage root (created on first use, with a .gitignore so nothing in it is ever committed). */
export function storageRoot(env: NodeJS.ProcessEnv = process.env): string {
  const root = path.resolve(env.HUB_STORAGE_DIR || DEFAULT_ROOT);
  fs.mkdirSync(root, { recursive: true });
  const ignore = path.join(root, '.gitignore');
  if (!fs.existsSync(ignore)) { try { fs.writeFileSync(ignore, '*\n!.gitignore\n'); } catch { /* read-only mount: nothing to protect */ } }
  return root;
}
