import { defineConfig, devices } from '@playwright/test'
export default defineConfig({
  testDir: './tests/integration', outputDir: './test-results/integration', workers: 1,
  use: { baseURL: 'http://127.0.0.1:4175', trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], channel: process.platform === 'win32' ? 'msedge' : undefined } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  ],
  webServer: [
    {
      command: `${process.platform === 'win32' ? 'mvnw.cmd' : 'sh ./mvnw'} test-compile spring-boot:test-run -Dspring-boot.test-run.main-class=es.upv.pin.backend.BrowserTestServer`,
      cwd: '../backend', url: 'http://127.0.0.1:18084/api/auth/csrf', timeout: 180000, reuseExistingServer: false,
    },
    {
      command: 'npm run dev -- --host 127.0.0.1 --port 4175 --strictPort',
      url: 'http://127.0.0.1:4175', reuseExistingServer: false,
      env: { BROWSER_TEST_BACKEND: 'http://127.0.0.1:18084' },
    },
  ],
})
