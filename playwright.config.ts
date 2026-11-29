import { defineConfig, devices } from '@playwright/test';

// Testa o site estático gerado por `npm run build` (pasta out/).
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: 'http://localhost:4173', trace: 'off' },
  webServer: { command: 'npx http-server out -p 4173 -s -c-1', url: 'http://localhost:4173/', reuseExistingServer: true, timeout: 30_000 },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }, testIgnore: /mobile\.spec/ },
    { name: 'celular', use: { ...devices['Pixel 7'] }, testMatch: /mobile\.spec/ },
  ],
});
