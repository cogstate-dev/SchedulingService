import { defineConfig } from '@playwright/test'

// Ports are fixed so the three servers can find each other; they differ from the development defaults.
const STUB_PORT = 9091
const API_PORT = 5180
const UI_PORT = 5174

export default defineConfig({
  testDir: 'e2e',
  // All tests share one stub Calendly and one service, so they run one at a time.
  workers: 1,
  fullyParallel: false,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${UI_PORT}`,
    // Set E2E_BROWSER_CHANNEL=chrome (or msedge) to use an installed browser instead of Playwright's Chromium.
    channel: process.env.E2E_BROWSER_CHANNEL || undefined,
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      // Stub Calendly: tests arrange its responses through WireMock's admin API.
      command: `dotnet run --no-build --project ../SchedulingService/TestSupport -- ${STUB_PORT}`,
      url: `http://localhost:${STUB_PORT}/__admin/health`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      // The real SchedulingService, pointed at the stub instead of api.calendly.com.
      command: 'dotnet run --no-build --no-launch-profile --project ../SchedulingService/SchedulingService',
      url: `http://localhost:${API_PORT}/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ASPNETCORE_URLS: `http://localhost:${API_PORT}`,
        Calendly__BaseUrl: `http://localhost:${STUB_PORT}`,
        Calendly__AccessToken: 'e2e-test-token',
        ConfiguredClinician__CalendlyUserUri: 'https://api.calendly.com/users/E2E',
        ConfiguredClinician__EventTypeUri: 'https://api.calendly.com/event_types/E2E',
      },
    },
    {
      // The real UI, proxying /api to that service.
      command: `npm run dev -- --port ${UI_PORT} --strictPort --bypass-lock`,
      url: `http://localhost:${UI_PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { API_PROXY_TARGET: `http://localhost:${API_PORT}` },
    },
  ],
})
