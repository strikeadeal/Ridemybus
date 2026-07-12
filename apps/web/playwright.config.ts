import { defineConfig } from '@playwright/test';

const workerOrigin = 'http://127.0.0.1:8787';

export default defineConfig({
  testDir: './e2e',
  timeout: 120_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: 'http://127.0.0.1:5173',
    browserName: 'webkit',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'npm run dev -w @ridemybus/room-worker -- --ip 127.0.0.1 --port 8787 --var ALLOWED_ORIGINS:http://127.0.0.1:5173',
      url: `${workerOrigin}/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: `VITE_ROOM_API_URL=${workerOrigin} VITE_ROOM_CONNECT_ORIGINS="${workerOrigin} ws://127.0.0.1:8787" npm run dev -w @ridemybus/web -- --host 127.0.0.1`,
      url: 'http://127.0.0.1:5173/Ridemybus/',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});
