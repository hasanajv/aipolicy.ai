import { defineConfig } from 'vitest/config';

// Each test file starts its own in-memory Postgres (PGlite) and hashes passwords with Argon2id,
// so the first test in a file can take several seconds when files run in parallel.
// Every setup() migrates a new database from zero (about 7 s locally with 227 migrations, several times that on a
// loaded CI runner), so a test that calls setup() four times passed 30 s on CI (run 48240934626). Copying one migrated
// database per file was faster but doubled the memory of large files (PGlite instances), so the limit is raised instead.
export default defineConfig({ test: { testTimeout: 90_000, hookTimeout: 90_000, env: { CRAWL_HOST_GAP_MS: '0' }, setupFiles: ['./test/setup.ts'] } });
