# CTOP Setup Application

The **CTOP Setup Application**: a new React + TypeScript (Vite) application, built from scratch, in which clinicians and administrators configure their setup. Its availability screens are **View Availability** (read-only, the default page) and **Manage Availability**, both reached from the application's sidebar navigation.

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

View Availability and Manage Availability then show the Clinician's real Weekly Hours, Date-Specific Hours and time zone. If their Calendly Schedule holds hours the screens cannot represent (several intervals on one day or date, or a date with no intervals), both say so and point to Calendly instead of showing hours or a form; View Availability still shows the Available Meeting Times.

### End-to-end tests

```
npm run test:e2e
```

Playwright drives the real UI against the real SchedulingService, whose Calendly address points at a stub Calendly HTTP server (WireMock.Net, `../SchedulingService/TestSupport`). The command builds the .NET solution, then Playwright starts the stub (port 9091), the service (5180) and the UI (5174); each test arranges Calendly's responses through the stub in `e2e/calendlyStub.ts`. The application opens on View Availability; `e2e/navigation.ts` (`openManage`) goes on to Manage Availability. It needs the .NET 10 SDK, and a browser: run `npx playwright install chromium` once, or set `E2E_BROWSER_CHANNEL=chrome` (or `msedge`) to use an installed one. Run it from a shell with an uppercase drive letter, as above. No Calendly account or token is involved.

## Structure

`src/App.tsx` is the application shell: its sidebar is the CTOP Setup Application's navigation. Its pages are Home, **View Availability** (the default page, directly above Manage in the sidebar) and **Manage Availability**; "Edit availability" on View goes to Manage, and a "View availability" link on Manage goes back. `src/main.tsx` wires in the availability client (the HTTP one).

The availability screens live in `src/availability`:

| Screen | Page | Purpose |
| --- | --- | --- |
| View Availability | `ViewAvailability.tsx` | Read-only glance, no inputs and no Save Availability: Weekly hours; Date-Specific Hours (upcoming only, each saying which weekly hours it replaces); Next 14 days (the hours that apply each day, date-specific days highlighted with a "Date-specific" badge); Available Meeting Times. States: loading, empty (all Unavailable, "No date-specific hours.", "No available meeting times."), load error with Retry, meeting-times error isolated in its own section, unsupported schedule. |
| Manage Availability | `ManageAvailability.tsx` | The editor: Weekly Hours, Date-Specific Hours, Save Availability. |

Both screens read through the same `AvailabilityClient` (`loadAvailability`, `getMeetingTimes`) and share `MeetingTimes`. The Next 14 days list is a display derivation of the loaded hours; meeting slots are never computed in the UI.

| File | Role |
| --- | --- |
| `ManageAvailability.tsx` / `.css` | The screen: loading, form state (reducer), validation gate, Save Availability |
| `saveMessage.ts` | Pure helper: the success message for a save, from what changed against the last loaded or saved availability |
| `ViewAvailability.tsx` / `.css` | The read-only screen; `viewAvailabilityDates.ts` holds its date and time formatting and the effective hours of a date |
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

- Loading and saving are real: Manage Availability reads and writes the Configured Clinician's default Calendly Schedule through the SchedulingService (`GET` and `PUT /api/availability`). Any rejected save (invalid, rejected by Calendly, rate-limited, Calendly down, schedule became unsupported) shows the existing save-failure state; Date-Specific Hours dated before today are dropped on save. A successful save says what it saved, measured against the availability last loaded or saved: "Working hours saved." (Weekly Hours changed), "Date-specific hours saved." (Date-Specific Hours added, edited or removed), both sentences in one banner when both changed, and "Availability saved." when nothing changed; `saveMessage.ts` holds the comparison. Available Meeting Times are real too (`GET /api/availability/meeting-times`): the configured event type's Calendly available times from now to 31 days ahead, in the schedule's time zone. It needs `ConfiguredClinician:EventTypeUri` (see the root README); without it, or when Calendly fails, only that section shows its error state and Retry. Do not save to a real Calendly account until the admin-token probe result is recorded.
- The service acts for one Configured Clinician; sign-in, own-data enforcement and the Clinician-to-Calendly mapping are still open.
- The time zone is read from the Calendly Schedule and shown read-only.
- Times are validated in 15-minute steps (`step=900`; 14:03 is flagged and blocks Save Availability). Follow-up outside this Initiative: replace the native time inputs with a Calendly-style dropdown of 15-minute slots.
