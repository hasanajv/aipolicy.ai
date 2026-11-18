import { defineConfig } from 'vitest/config';

// Each test file starts its own in-memory Postgres (PGlite) and hashes passwords with Argon2id,
// so the first test in a file can take several seconds when files run in parallel.
export default defineConfig({ test: { testTimeout: 30_000, hookTimeout: 30_000, env: { CRAWL_HOST_GAP_MS: '0' }, setupFiles: ['./test/setup.ts'] } });
