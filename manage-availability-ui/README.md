# CTOP Setup Application

The **CTOP Setup Application**: a new React + TypeScript (Vite) application, built from scratch, in which clinicians and administrators configure their setup. Its first screen is **Manage Availability**, reached from the application's sidebar navigation.

## Run

Use a shell whose current directory has an uppercase drive letter (for example `C:\...`); on Windows, Vitest fails with "Cannot read properties of undefined (reading 'config')" when started from a lowercase `c:\...` path.

```
npm install
npm run dev        # http://localhost:5173
npm test           # Vitest + Testing Library
npm run build      # type-check + production build
npm run lint
```

### Against the SchedulingService

The app talks to the SchedulingService through relative `/api/...` paths. `npm run dev` proxies `/api` to `http://localhost:54638` (the service's http launch profile); set `API_PROXY_TARGET` to point elsewhere. Configure and start the service first (see the repository README: Calendly token and Clinician in user-secrets, then `dotnet run --project SchedulingService --launch-profile SchedulingService.Api` from `SchedulingService/`).

Manage Availability then shows the Clinician's real Weekly Hours, Date-Specific Hours and time zone. If their Calendly Schedule holds hours the screen cannot represent (several intervals on one day or date, or a date with no intervals), it says so and points to Calendly instead of showing a form.

### End-to-end tests

```
npm run test:e2e
```

Playwright drives the real UI against the real SchedulingService, whose Calendly address points at a stub Calendly HTTP server (WireMock.Net, `../SchedulingService/TestSupport`). The command builds the .NET solution, then Playwright starts the stub (port 9091), the service (5180) and the UI (5174); each test arranges Calendly's responses through the stub in `e2e/calendlyStub.ts`. It needs the .NET 10 SDK, and a browser: run `npx playwright install chromium` once, or set `E2E_BROWSER_CHANNEL=chrome` (or `msedge`) to use an installed one. Run it from a shell with an uppercase drive letter, as above. No Calendly account or token is involved.

## Structure

`src/App.tsx` is the application shell: its sidebar is the CTOP Setup Application's navigation, and Manage Availability is one of its pages. `src/main.tsx` wires in the availability client (the HTTP one).

The Manage Availability screen lives in `src/availability`:

| File | Role |
| --- | --- |
| `ManageAvailability.tsx` / `.css` | The screen: loading, form state (reducer), validation gate, Save Availability |
| `WeeklyHours.tsx` | Presentational Weekly Hours list (Monday to Sunday) |
| `weeklyHoursRules.ts` | Day labels and range validation |
| `availabilityClient.ts` | The single client interface: `loadAvailability`, `saveAvailability`, `getMeetingTimes` (TODOs for the open integration points live here) |
| `httpAvailabilityClient.ts` | `AvailabilityClient` over `/api/availability`; rejects with `UnsupportedScheduleError` for the service's unsupported-schedule problem and `ApiError` otherwise (`availabilityErrors.ts`) |
| `mockAvailabilityClient.ts` | In-memory mock for component tests and the View Availability prototype; can simulate save failure, custom or empty meeting times, and meeting-times failure |
| `clientContext.ts` / `AvailabilityClientProvider.tsx` | Hands the client to components; wired in `src/main.tsx` |
| `MeetingTimes.tsx` | Available Meeting Times: slots from `getMeetingTimes` grouped by date, with loading, empty and error states; refetched after each successful Save Availability |
| `types.ts` | Payload shapes, including room for Date-Specific Hours |

Components depend only on `AvailabilityClient`. A SchedulingService-backed client replaces the mock in `src/main.tsx` without changing the components.

## Status and follow-ups

- Loading and saving are real: Manage Availability reads and writes the Configured Clinician's default Calendly Schedule through the SchedulingService (`GET` and `PUT /api/availability`). Any rejected save (invalid, rejected by Calendly, rate-limited, Calendly down, schedule became unsupported) shows the existing save-failure state; Date-Specific Hours dated before today are dropped on save. Available Meeting Times (`GET /api/availability/meeting-times`) is not built in the service yet, so it shows its existing error state until a later Task adds it. Do not save to a real Calendly account until the admin-token probe result is recorded.
- The service acts for one Configured Clinician; sign-in, own-data enforcement and the Clinician-to-Calendly mapping are still open.
- The time zone is read from the Calendly Schedule and shown read-only.
- Times are validated in 15-minute steps (`step=900`; 14:03 is flagged and blocks Save Availability). Follow-up outside this Initiative: replace the native time inputs with a Calendly-style dropdown of 15-minute slots.
