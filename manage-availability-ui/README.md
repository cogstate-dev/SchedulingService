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

Open the app with `?mockSaveFail=1` to make the mock reject Save Availability.

## Structure

`src/App.tsx` is the application shell: its sidebar is the CTOP Setup Application's navigation, and Manage Availability is one of its pages. `src/main.tsx` wires in the availability client.

The Manage Availability screen lives in `src/availability`:

| File | Role |
| --- | --- |
| `ManageAvailability.tsx` / `.css` | The screen: loading, form state (reducer), validation gate, Save Availability |
| `WeeklyHours.tsx` | Presentational Weekly Hours list (Monday to Sunday) |
| `weeklyHoursRules.ts` | Day labels and range validation |
| `availabilityClient.ts` | The single client interface: `loadAvailability`, `saveAvailability`, `getMeetingTimes` (TODOs for the open integration points live here) |
| `mockAvailabilityClient.ts` | In-memory mock, can simulate save failure, custom or empty meeting times, and meeting-times failure |
| `clientContext.ts` / `AvailabilityClientProvider.tsx` | Hands the client to components; wired in `src/main.tsx` |
| `MeetingTimes.tsx` | Available Meeting Times: slots from `getMeetingTimes` grouped by date, with loading, empty and error states; refetched after each successful Save Availability |
| `types.ts` | Payload shapes, including room for Date-Specific Hours |

Components depend only on `AvailabilityClient`. A SchedulingService-backed client replaces the mock in `src/main.tsx` without changing the components.

## Status and follow-ups

- Delivers the UI only, against an in-memory mock; no SchedulingService or Calendly calls.
- Follow-up: a SchedulingService-backed availability client to replace the mock in `src/main.tsx`.
- Open integration points, to be settled with that client: the API contract, which system holds the master copy of availability, the clinician-to-Calendly mapping, and time-zone handling. The time zone is currently shown read-only from the client.
- Times are validated in 15-minute steps (`step=900`; 14:03 is flagged and blocks Save Availability). Follow-up outside this Initiative: replace the native time inputs with a Calendly-style dropdown of 15-minute slots.
