import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  use: { baseURL: 'http://127.0.0.1:4173', locale: 'pt-BR' },
  webServer: { command: 'npm run dev', url: 'http://127.0.0.1:4173' }
});
