import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 3,
  timeout: 18000,
  use: { baseURL: 'http://127.0.0.1:6191' },
  webServer: {
    command:
      'node_modules/.bin/http-server storybook-static -p 6191 -a 127.0.0.1 -c-1',
    url: 'http://127.0.0.1:6191',
  },
})
