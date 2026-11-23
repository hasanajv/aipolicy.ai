#!/usr/bin/env node
// M8.9 — secret scanning (docs/OPERATIONS.md §4). Fails (exit 1) when a file of the project contains something that
// looks like a real credential: provider API keys, private keys, a database address with a password, a key in the
// format of our own key sets ("1:<base64 of 32 bytes>"), or a filled-in secret variable in an .env-style file.
//
//   npm run check:secrets            (from api/; scans the whole project folder, one level above api/)
//   node api/scripts/check-secrets.mjs [folder]
//
// Which files: in a git checkout, exactly the files git tracks (`git ls-files`), so a local deploy/.env that is
// correctly ignored is not reported but a committed one is. Outside git (a copied folder), every file except
// node_modules, build output, storage and local `.env` / `.env.local` files (reported by name as a reminder, not as a
// failure; they hold the server's secrets and are git-ignored). Other env files (.env.example, site/.env.production with
// the public API address) are scanned like any file. Binary files and files over 2 MB are skipped.
//
// A line that is a known, harmless example can carry the marker `secret-scan: allow` (with a reason next to it).
// Never add the marker to a real value: remove the value and rotate it (docs/OPERATIONS.md §6).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] ?? path.join(here, '..', '..'));
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'demo-dist', 'build', '.astro', 'storage', 'coverage', '.vite', 'android', 'ios', '.next', '.cache']);
const MAX_BYTES = 2 * 1024 * 1024;

/** Each rule: a name and a pattern; `test` may veto a match (placeholders, local test addresses). */
const RULES = [
  { name: 'private key', re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/ },
  { name: 'AWS access key', re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { name: 'GitHub token', re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36}\b|\bgithub_pat_[A-Za-z0-9_]{60,}\b/ },
  { name: 'OpenAI key', re: /\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{32,}\b/, test: (m) => !/^sk-ant-/.test(m) && /[A-Z]/.test(m) && /\d/.test(m) },   // real keys mix cases and digits; 'sk-telecom-…' in an address does not
  { name: 'Anthropic key', re: /\bsk-ant-[A-Za-z0-9_-]{32,}\b/ },
  { name: 'Slack token', re: /\bxox[abposr]-[A-Za-z0-9-]{10,}\b/ },
  { name: 'Stripe live key', re: /\b[rs]k_live_[A-Za-z0-9]{20,}\b/ },
  { name: 'Google API key', re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: 'Meta / WhatsApp access token', re: /\bEAA[A-Za-z0-9]{100,}\b/ },
  { name: 'Cloudflare Turnstile secret', re: /\b0x4AAAAAAA[A-Za-z0-9_-]{20,}\b/ },
  // A database address with a password, unless it is a local or obviously made-up one.
  { name: 'database URL with password', re: /\bpostgres(?:ql)?:\/\/[^\s:@/'"`]+:([^\s@/'"`]+)@([^\s/:'"`]+)/,
    test: (m, g) => !/^(?:localhost|127\.0\.0\.1|db|postgres|host|HOST|example\.\w+|.*\.example\.\w+|\$\{?\w+\}?)$/.test(g[2] ?? '') && !/^(?:PASSWORD|password|\[YOUR-PASSWORD\]|pass|secret|x+|\*+|\$\{?\w+\}?|<[^>]+>)$/.test(g[1] ?? '') },
  // Our own key-set format (REPORT_ENCRYPTION_KEYS, STAFF_TOTP_KEYS, CONFIG_SECRETS_KEY): "<version>:<base64 of 32 bytes>".
  { name: 'aipolicy key set value', re: /(?:^|[=\s'"`,])\d{1,3}:[A-Za-z0-9+/]{43}=(?=$|[\s'"`,])/ },
  // A filled-in secret variable in an env-style line (NAME=value), e.g. HASH_SECRET=…, *_TOKEN=…, *_API_KEY=….
  { name: 'secret variable with a value', re: /^\s*(?:export\s+)?([A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|API_KEY|PRIVATE_KEY|ENCRYPTION_KEYS?|TOTP_KEYS|SECRETS_KEY))\s*=\s*['"]?([^\s'"#]{16,})/,
    test: (m, g) => !/^(?:\$|<|change-?me|replace|your|example|xxx|\.\.\.)/i.test(g[2] ?? '') && !/\$\(|\$\{|openssl|secret_b64/.test(m) },
];

function listFiles() {
  try {
    const out = execFileSync('git', ['-C', root, 'ls-files', '-z'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return { files: out.split('\0').filter(Boolean).map((f) => path.join(root, f)), git: true, localEnv: [] };
  } catch { /* not a git checkout */ }
  const files = [], localEnv = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(p); continue; }
      if (!e.isFile()) continue;
      if (/^\.env(\.local)?$/.test(e.name)) { localEnv.push(path.relative(root, p)); continue; }
      files.push(p);
    }
  };
  walk(root);
  return { files, git: false, localEnv };
}

const { files, git, localEnv } = listFiles();
const findings = [];
let scanned = 0;
for (const file of files) {
  let st; try { st = fs.statSync(file); } catch { continue; }
  if (!st.isFile() || st.size > MAX_BYTES) continue;
  const buf = fs.readFileSync(file);
  if (buf.includes(0)) continue;   // binary
  scanned++;
  const rel = path.relative(root, file);
  if (git && /(^|\/)\.env(\.local)?$/.test(rel)) findings.push({ file: rel, line: 0, rule: 'committed .env file' });
  const lines = buf.toString('utf8').split('\n');
  lines.forEach((line, i) => {
    if (line.includes('secret-scan: allow')) return;
    for (const r of RULES) {
      const g = r.re.exec(line);
      if (g && (!r.test || r.test(g[0], g))) findings.push({ file: rel, line: i + 1, rule: r.name });
    }
  });
}

console.log(`Secret scan: ${scanned} files (${git ? 'tracked by git' : 'folder walk'}) under ${root}.`);
if (localEnv.length) console.log(`  Local env files not scanned (they must never be committed): ${localEnv.join(', ')}`);
if (!findings.length) { console.log('Secret scan: OK, nothing that looks like a credential.'); process.exit(0); }
// The matched text itself is never printed (it may be a real secret): file, line and rule only.
for (const f of findings) console.log(`  ${f.file}${f.line ? `:${f.line}` : ''}  ${f.rule}`);
console.log(`Secret scan: ${findings.length} finding(s). Remove the value, rotate it if it was real (docs/OPERATIONS.md §6), or mark a harmless example with "secret-scan: allow".`);
process.exit(1);
