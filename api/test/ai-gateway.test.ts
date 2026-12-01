// aipolicy 2.0 Phase 1 (docs/COST-CONTROLS.md §1; brief Part VI 6.6, Part XII.E "No AI provider can be called directly
// from the frontend" and "No agent can bypass the central gateway"). Static checks over the source and the built
// bundles: they fail the build when any module other than the gateway (src/ai/llm.ts) imports a provider SDK, creates a
// provider client, reads a provider key or addresses a provider host, or when the site or the admin panel contains one.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const api = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.resolve(api, '..');
const GATEWAY = 'src/ai/llm.ts';

function files(dir: string, exts: RegExp, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) files(p, exts, out); else if (exts.test(e.name)) out.push(p);
  }
  return out;
}
const rel = (p: string, base = api) => path.relative(base, p).replace(/\\/g, '/');

/** Provider SDK packages (any of these imported or required anywhere means a direct provider client). */
const SDK = /(?:from\s+|import\s*\(\s*|require\s*\(\s*)['"](@anthropic-ai\/[^'"]+|openai(?:\/[^'"]*)?|@google\/generative-ai|@google\/genai|@mistralai\/[^'"]+|cohere-ai|groq-sdk|@aws-sdk\/client-bedrock[^'"]*|ai\/[^'"]*|@ai-sdk\/[^'"]+)['"]/;
/** Provider API hosts. */
const HOSTS = /api\.openai\.com|api\.anthropic\.com|generativelanguage\.googleapis\.com|api\.mistral\.ai|api\.cohere\.(?:ai|com)|api\.groq\.com|bedrock-runtime\.|openai\.azure\.com|aiplatform\.googleapis\.com/;
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('one central AI gateway (static)', () => {
  const src = files(path.join(api, 'src'), /\.(ts|mts|js|mjs)$/);
  const scripts = files(path.join(api, 'scripts'), /\.(ts|mts|js|mjs)$/);

  it('only the gateway imports a provider SDK (api/src, api/scripts)', () => {
    const hits = [...src, ...scripts].filter((f) => rel(f) !== GATEWAY && SDK.test(fs.readFileSync(f, 'utf8'))).map((f) => rel(f));
    expect(hits).toEqual([]);
    // and the gateway does (so this test would notice if the SDKs moved elsewhere)
    expect(SDK.test(fs.readFileSync(path.join(api, GATEWAY), 'utf8'))).toBe(true);
  });

  it('only the gateway creates provider clients or addresses provider hosts; only config.ts reads the keys', () => {
    const offenders: string[] = [];
    for (const f of [...src, ...scripts]) {
      const r = rel(f), t = code(fs.readFileSync(f, 'utf8'));
      if (r === GATEWAY) continue;
      if (/new\s+(OpenAI|Anthropic)\s*\(/.test(t)) offenders.push(`${r}: creates a provider client`);
      if (HOSTS.test(t)) offenders.push(`${r}: addresses a provider host`);
      if (r !== 'src/config.ts' && /(process\.)?env\.(OPENAI_API_KEY|ANTHROPIC_API_KEY)\b/.test(t)) offenders.push(`${r}: reads a provider key`);
      // (Only whether a key is set may be read elsewhere: the configuration centre shows "set / not set".)
      if (/(?<!!!\s*[\w.]*)\.(openai|anthropic)\.apiKey\b/.test(t.replace(/!!\s*[\w.]+\.(openai|anthropic)\.apiKey\b/g, '')) && r !== 'src/config.ts') offenders.push(`${r}: reads a provider key from the configuration`);
      if (/\bfetch\s*\([^)]*(openai|anthropic)/i.test(t)) offenders.push(`${r}: calls a provider over HTTP`);
    }
    expect(offenders).toEqual([]);
  });

  it('the test stand-in (fakeAi) is never used by the server, the worker or a job', () => {
    const hits = src.filter((f) => rel(f) !== GATEWAY && /\bfakeAi\b/.test(code(fs.readFileSync(f, 'utf8')))).map((f) => rel(f));
    expect(hits).toEqual([]);
  });

  it('every AI client is created by createAi (the gateway) and nothing else', () => {
    // Callers receive an `Ai` (the gateway's interface); the only factory is createAi. Anything implementing the
    // interface by hand in src/ would bypass it.
    const hits = src.filter((f) => rel(f) !== GATEWAY && /:\s*Ai\s*=\s*\{|as\s+Ai\b/.test(code(fs.readFileSync(f, 'utf8')))).map((f) => rel(f));
    expect(hits).toEqual([]);
  });
});

describe('no frontend calls an AI provider (site and admin, sources and built bundles)', () => {
  const dirs = [
    ['site/src', /\.(astro|jsx?|tsx?|mjs|vue|svelte|html|json)$/], ['site/public', /\.(js|mjs|html|json)$/], ['site/dist', /\.(js|mjs|html)$/],
    ['admin/src', /\.(jsx?|tsx?|mjs|html)$/], ['admin/dist', /\.(js|mjs|html)$/], ['admin/demo-dist', /\.(js|mjs|html)$/], ['admin/index.html', /x/],
  ] as const;
  it('no provider SDK, provider host or provider key name in any frontend file', () => {
    const offenders: string[] = [];
    let scanned = 0;
    for (const [d, ext] of dirs) {
      const p = path.join(root, d);
      const list = fs.existsSync(p) && fs.statSync(p).isFile() ? [p] : files(p, ext);
      for (const f of list) {
        const t = fs.readFileSync(f, 'utf8');
        scanned++;
        if (SDK.test(t)) offenders.push(`${rel(f, root)}: provider SDK`);
        if (HOSTS.test(t)) offenders.push(`${rel(f, root)}: provider host`);
        if (/\b(OPENAI_API_KEY|ANTHROPIC_API_KEY)\b/.test(t) && !/^admin\/(src|dist|demo-dist)\//.test(rel(f, root))) offenders.push(`${rel(f, root)}: provider key name`);
        if (/\bsk-(?:proj-|ant-api\d\d-)?(?=[A-Za-z0-9_-]*\d)(?=[A-Za-z0-9_-]*[A-Z])[A-Za-z0-9_-]{32,}/.test(t)) offenders.push(`${rel(f, root)}: something that looks like a provider key`);
      }
    }
    expect(scanned).toBeGreaterThan(50);
    expect(offenders).toEqual([]);
  });

  it('the frontends depend on no provider SDK', () => {
    for (const pkg of ['site/package.json', 'admin/package.json']) {
      const p = path.join(root, pkg);
      if (!fs.existsSync(p)) continue;
      const j = JSON.parse(fs.readFileSync(p, 'utf8'));
      const deps = Object.keys({ ...j.dependencies, ...j.devDependencies });
      expect(deps.filter((d) => /openai|anthropic|generative-ai|genai|mistral|cohere|groq|@ai-sdk|^ai$/.test(d)), pkg).toEqual([]);
    }
  });
});
