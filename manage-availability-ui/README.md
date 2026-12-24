# CTOP Setup Application

The **CTOP Setup Application**: a new React + TypeScript (Vite) application, built from scratch, in which clinicians and administrators configure their setup. Its one **Availability** screen is reached from the application's sidebar navigation. It is read-only by default (view mode); "Edit availability" turns the same controls on in place (edit mode, with Save and Cancel).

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

The Availability screen then shows the Clinician's real Weekly Hours, Date-Specific Hours and time zone. If their Calendly Schedule holds hours the screen cannot represent (overlapping intervals on a weekday, several intervals or none on a date, or anything else it cannot show without loss), it says so and points to Calendly instead of showing hours, and offers no Edit availability.

### End-to-end tests

```
npm run test:e2e
```

Playwright drives the real UI against the real SchedulingService, whose Calendly address points at a stub Calendly HTTP server (WireMock.Net, `../SchedulingService/TestSupport`). The command builds the .NET solution, then Playwright starts the stub (port 9091), the service (5180) and the UI (5174); each test arranges Calendly's responses through the stub in `e2e/calendlyStub.ts`. The application opens on the Availability screen; `e2e/editMode.ts` (`openEdit`) opens it and turns on edit mode. It needs the .NET 10 SDK, and a browser: run `npx playwright install chromium` once, or set `E2E_BROWSER_CHANNEL=chrome` (or `msedge`) to use an installed one. Run it from a shell with an uppercase drive letter, as above. No Calendly account or token is involved.

## Structure

`src/App.tsx` is the application shell: its sidebar is the CTOP Setup Application's navigation. Its pages are Home and **Availability** (the default page); there is no separate View and Manage page. `src/main.tsx` wires in the availability client (the HTTP one).

The Availability screen lives in `src/availability`:

| Mode | Component | Purpose |
| --- | --- | --- |
| View (default) | `AvailabilityReadOnly.tsx` | Read-only, no inputs: Weekly hours, with every time range of a weekday listed in start-time order; Date-Specific Hours (upcoming only, each saying which weekly hours, with all of that weekday's ranges, it replaces); "Time zone: <zone>". Shown with "Edit availability" and, after a save, the success message. States (in `AvailabilityScreen.tsx`): loading, empty (all Unavailable, "No date-specific hours."), load error with Retry, unsupported schedule; "Edit availability" shows only when availability is loaded and supported. |
| Edit | `AvailabilityEditor.tsx` | The same controls editable in place (every range of an enabled weekday has its own start and end inputs, named "Monday start time" for a day with one range and "Monday range 2 start time" when it has several; a range with a missing time, a time off the 15-minute grid, an end not after its start, or an overlap with another range of that day is flagged on that range, touching ranges are allowed, and any error blocks Save; each enabled weekday has an "Add time range to Monday" icon button that appends a one-hour range starting one hour after the day's latest range ends, or with empty times, flagged, when that would end after 23:45; each range has a "Remove Monday range 2" icon button, hidden when it is the day's only range, which is turned off with its toggle instead; disabled days show neither; ranges keep their on-screen order while editing and are sorted by start time on save), started from the last loaded or saved availability, with Save Availability and Cancel. Cancel discards edits without a prompt and returns to view mode. A successful save returns to view mode showing the saved hours; a failed save shows the failure banner and stays in edit mode. |

Both modes read and write through the same `AvailabilityClient` (`loadAvailability`, `saveAvailability`).

| File | Role |
| --- | --- |
| `AvailabilityScreen.tsx` | The screen: loads availability, holds the last loaded or saved availability, switches between view and edit mode, shows the success message |
| `AvailabilityEditor.tsx` / `ManageAvailability.css` | Edit mode: form state (reducer), validation gate, Save Availability and Cancel |
| `saveMessage.ts` | Pure helper: the success message for a save, from what changed against the last loaded or saved availability |
| `AvailabilityReadOnly.tsx` / `ViewAvailability.css` | View mode rendering; `viewAvailabilityDates.ts` holds its date helpers and the effective hours of a date |
| `timeRange.ts` | The one Time Range module (imports only `types.ts`): validity checks and their messages (missing time, off the 15-minute step, end not after start), the 15-minute step, the 09:00-17:00 default, ordering and formatting |
| `WeeklyHours.tsx` | Presentational Weekly Hours list (Monday to Sunday) |
| `weeklyHoursRules.ts` | Per-day rules: day labels, overlaps within a day, and `nextRange` (the range added to a day) |
| `dateSpecificHoursRules.ts` | Per-date rules: a valid and unique date |
| `availabilityClient.ts` | The single client interface: `loadAvailability`, `saveAvailability` (TODOs for the open integration points live here) |
| `httpAvailabilityClient.ts` | `AvailabilityClient` over `/api/availability`; rejects with `UnsupportedScheduleError` for the service's unsupported-schedule problem and `ApiError` otherwise (`availabilityErrors.ts`) |
| `mockAvailabilityClient.ts` | In-memory mock for component tests; can simulate save failure |
| `clientContext.ts` / `AvailabilityClientProvider.tsx` | Hands the client to components; wired in `src/main.tsx` |
| `types.ts` | Payload shapes, including room for Date-Specific Hours |

Components depend only on `AvailabilityClient`. A SchedulingService-backed client replaces the mock in `src/main.tsx` without changing the components.

## Status and follow-ups

- Loading and saving are real: the Availability screen reads and writes the Configured Clinician's default Calendly Schedule through the SchedulingService (`GET` and `PUT /api/availability`). Any rejected save (invalid, rejected by Calendly, rate-limited, Calendly down, schedule became unsupported) shows the existing save-failure state; Date-Specific Hours dated before today are dropped on save. A successful save says what it saved, measured against the availability last loaded or saved: "Working hours saved." (Weekly Hours changed), "Date-specific hours saved." (Date-Specific Hours added, edited or removed), both sentences in one banner when both changed, and "Availability saved." when nothing changed; `saveMessage.ts` holds the comparison. The screen shows neither Available Meeting Times nor a Next 14 days list; the service still offers `GET /api/availability/meeting-times`, but the UI no longer calls it. Do not save to a real Calendly account until the admin-token probe result is recorded.
- The service acts for one Configured Clinician; sign-in, own-data enforcement and the Clinician-to-Calendly mapping are still open.
- The time zone is read from the Calendly Schedule and shown read-only.
- Times are validated in 15-minute steps (`step=900`; 14:03 is flagged and blocks Save Availability). Follow-up outside this Initiative: replace the native time inputs with a Calendly-style dropdown of 15-minute slots.
