# SchedulingService
CTOP Service to schedule availability of clinicians using Calendly API integration


## Running the service

The service is a .NET 10 solution in `SchedulingService/` (`SchedulingService.slnx`). For now it serves one **Configured Clinician** named in configuration; every caller acts for that Clinician, so run it only in development or demo environments. Calendly is the master copy of availability: the service stores nothing and translates the Clinician's default Calendly Schedule.

### Configuration

| Setting | Meaning |
| --- | --- |
| `Calendly:BaseUrl` | Calendly API address; defaults to `https://api.calendly.com` |
| `Calendly:AccessToken` | Calendly personal access token. **Secret**: never commit or log it |
| `ConfiguredClinician:CalendlyUserUri` | The Clinician's Calendly user URI, e.g. `https://api.calendly.com/users/XXXX` |
| `ConfiguredClinician:EventTypeUri` | The Calendly event type whose available times are the Available Meeting Times, e.g. `https://api.calendly.com/event_types/YYYY`. Optional: without it only `GET /api/availability/meeting-times` fails (500) |

Set the secrets with user-secrets (the Api project already has a user-secrets id), from `SchedulingService/`:

```
dotnet user-secrets set "Calendly:AccessToken" "<your token>" --project SchedulingService
dotnet user-secrets set "ConfiguredClinician:CalendlyUserUri" "https://api.calendly.com/users/XXXX" --project SchedulingService
dotnet user-secrets set "ConfiguredClinician:EventTypeUri" "https://api.calendly.com/event_types/YYYY" --project SchedulingService
```

When deployed, use environment variables (`Calendly__AccessToken`, ...) or the secret store instead. Reading your own schedule with your own token is fine for a manual check; never commit a token.

### Run with the UI

```
cd SchedulingService
dotnet run --project SchedulingService --launch-profile SchedulingService.Api   # http://localhost:54638
cd ../manage-availability-ui
npm run dev                                                                     # http://localhost:5173, proxies /api to the service
```

`GET /api/availability` returns the default Calendly Schedule as the `Availability` shape (`timeZone`, seven `weeklyHours` days Monday to Sunday, `dateSpecificHours`). A Weekly Hours day is `{ "day": "monday", "enabled": true, "ranges": [{ "start": "09:00", "end": "12:00" }, { "start": "13:00", "end": "17:00" }] }`: one or more time ranges (`"HH:mm"`) sorted by start, and `"ranges": []` for a disabled day. A Date-Specific Hours entry stays `{ "date": "2026-12-24", "start": "10:00", "end": "12:00" }`. Two ranges of one weekday overlap when one starts before the other ends; ranges that only touch (09:00-12:00 and 12:00-13:00) are allowed. Failures are RFC 9457 `application/problem+json`:

| Status | When |
| --- | --- |
| 404 | The Clinician has no default Calendly Schedule |
| 409, `type` `urn:ctop:scheduling:unsupported-schedule` | The schedule has overlapping intervals on a weekday, more than one interval or none on a date rule, or anything else the application cannot represent; it cannot show it without loss, so it says to manage it in Calendly. Several non-overlapping intervals on a weekday are supported |
| 429 | Calendly rate-limited the request (its `Retry-After` is passed through) |
| 502 | Calendly could not be reached or answered 401, 403 or 5xx |

`PUT /api/availability` saves the whole `Availability` (Save Availability replaces everything) and answers 204. The service re-reads the Clinician's default Calendly Schedule, then `PATCH`es it with seven `wday` rules (one interval per time range, sorted by start; a disabled day has empty `intervals`) and one `date` rule per Date-Specific Hours entry. Calendly replaces the schedule's whole rule set, so rules not in the payload are dropped. Things to know:

- The schedule keeps its own time zone; a `timeZone` sent by the client is ignored.
- Date-Specific Hours dated before today **in the schedule's time zone** are dropped before writing (Calendly rejects past dates); this is not an error.
- A schedule the application cannot represent (see 409 above) is never overwritten: the PUT answers 409 and no `PATCH` is sent.
- Real-account verification of saving is pending the admin-token probe (Task 007); until it is recorded, do not save to a real Calendly account. Stubbed tests are unaffected.

Save failures, also `application/problem+json`:

| Status | When |
| --- | --- |
| 400 | The body is not JSON |
| 422 with `errors` (field to messages, e.g. `weeklyHours[0].ranges[1].end`) | The payload is invalid: not seven distinct days, an enabled day with no ranges, a time not as `HH:mm`, a range whose end is not after its start, overlapping ranges on a weekday (the error is on the later range's `start` and names the range it overlaps), an unreal or repeated date |
| 422 with Calendly's message in `detail` | Calendly answered 400 to the update |
| 409, 429, 502 | As for `GET`, including 404 when there is no default schedule |

`GET /api/availability/meeting-times` returns the Clinician's Available Meeting Times as `MeetingTime[]` (`date` "yyyy-MM-dd", `start` and `end` "HH:mm"), sorted by date and time. It asks Calendly (`GET /event_type_available_times`) once for the configured event type from now to 31 days ahead, the documented maximum, reads the event duration from the event type, and converts each UTC slot into the default Calendly Schedule's time zone; `end` is start plus the duration, so it can read earlier than `start` when a slot crosses midnight. An unsupported schedule does not block meeting times (only its time zone is used). Failures are the same problem+json as above (404 no default schedule, 429 with `Retry-After`, 502), and a missing `ConfiguredClinician:EventTypeUri` is a 500 whose `detail` names the setting. Reading your own event type with your own token is fine for a manual check. The CTOP Setup Application UI no longer calls this endpoint; the endpoint and the `ConfiguredClinician:EventTypeUri` setting stay.

`GET /health` answers 200 when the service is up.

### Tests

```
cd SchedulingService
dotnet test SchedulingService.slnx
```

Domain and Application tests use a fake `ICalendlyClient` (including past-date filtering at the time-zone day boundary); Infrastructure integration tests run the real Calendly client against a stub Calendly HTTP server (WireMock.Net, in `TestSupport`) and assert the exact `PATCH` body and the available-times request (event type, start, end, bearer token). Meeting-time conversion (including daylight-saving changes and slots crossing midnight UTC) is unit tested in Application.UnitTests. The same stub runs for the Playwright end-to-end tests of the UI; see `manage-availability-ui/README.md`.
