import { cloudflareTest } from '@cloudflare/vitest-pool-workers';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [cloudflareTest({
    wrangler: { configPath: './wrangler.jsonc' },
    // The published local runtime currently supports dates through 2026-07-08.
    miniflare: { compatibilityDate: '2026-07-08' },
  })],
  test: { include: ['test/**/*.test.ts'], disableConsoleIntercept: true },
});
