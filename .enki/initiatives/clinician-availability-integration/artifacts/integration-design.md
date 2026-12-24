# Integration design: Calendly availability

Status: **APPROVED by the Initiative Owner (2026-12-19).** Items marked *Proposed* were approved with the design as written; items marked *Open* are deliberately deferred to the next planning wave: Clinician authentication and mapping (D4, D5), which event type to use (D7), and where real-account tests run (D8).

## 1. Capability findings (Calendly API v2, docs current to 2026-12-16)

Base URL `https://api.calendly.com`. Doc index: https://developer.calendly.com/llms.txt

| Capability | Result | Source |
|---|---|---|
| Write Weekly Hours | **Yes.** `POST /user_availability_schedules` (name, timezone, rules; one `wday` rule per weekday required) and `PATCH /user_availability_schedules/{uuid}` (rules replace the whole rule set). Scope `availability:write`. | .../availability/create-user-availability-schedule.md, .../update-user-availability-schedule.md |
| Write Date-Specific Hours | **Yes.** Optional `date` rules on the same endpoints. Past dates rejected (POST: before today; PATCH: before yesterday, schedule time zone). | same pages; release note 2026-11-17 |
| Read schedules | `GET /user_availability_schedules?user=<uri>` and `/{uuid}`; scope `availability:read`. Returns `timezone` + `rules` (`type`, `intervals[{from,to}]` "hh:mm", `wday`/`date`). | .../list-user-availability-schedules.md |
| Delete schedule | No endpoint found. | endpoint index |
| Apply schedule to event type | `PATCH /event_type_availability_schedules?event_type=<uri>` (named schedule or custom hours). | .../update-event-type-availability.md |
| Available Meeting Times | `GET /event_type_available_times`: `event_type`, `start_time` (not in the past), `end_time` ≤ 31 days after start. Returns UTC `start_time` slots. Scope `event_types:read`. | .../list-event-type-available-times.md; release note 2026-07-09 |
| Busy times | `GET /user_busy_times`, max 7-day range. Not needed by this design. | .../list-user-busy-times.md |
| Users | `GET /users/me`, `GET /organization_memberships` (org-wide user URIs). | .../users, .../organizations |
| Auth | Personal access token (PAT; an org admin's PAT reaches organization data) or OAuth 2.1 + PKCE (access token 2 h). | docs/authentication/*.md |
| Rate limits | 500 req/user/min paid, 50 Free; headers `X-RateLimit-*`; 429 on excess. | api-docs/overview/rate-limits.md |
| Webhooks | No availability events; therefore Calendly-side edits cannot be pushed to us. | webhooks/overview.md |

**Conclusion:** Weekly Hours and Date-Specific Hours *can* be written through Calendly. The read-only fallback is therefore not required.

**Verbatim evidence** (page text re-fetched and quoted; fetched through a web-fetch helper, since this session has no direct fetch tool):

- Create, https://developer.calendly.com/api-docs/calendly-api/availability/create-user-availability-schedule.md — "POST https://api.calendly.com/user_availability_schedules", scope "`availability:write`". Weekly Hours: "Must include exactly one `wday` rule for each day of the week (sunday through saturday)." Date-Specific Hours: "`date` rules are optional overrides on top of the weekly rules." Past dates: "Date rules dated before today, in the schedule's timezone, will return `400 Bad Request`." Empty day: "If the interval array is empty, then there is no booking availability for that day." The request example includes `{"type": "date", "intervals": [{"from": "09:00", "to": "12:00"}], "date": "2026-12-22"}`.
- Update, https://developer.calendly.com/api-docs/calendly-api/availability/update-user-availability-schedule.md — "PATCH https://api.calendly.com/user_availability_schedules/{uuid}", scope "`availability:write`". "When rules is sent, it replaces the schedule's entire rule set." "To change part of the rules, such as one weekday or one date, read the schedule with GET ..., edit it, and send all the rules back." Past dates: "date rules dated before yesterday, in the schedule's timezone, return 400." Changes "apply to every Event Type that uses the schedule."
- Release note, https://developer.calendly.com/release-notes/2026/11/17.md — "You can now create an availability schedule for a user and change an existing one." Create: "for the authenticated user" (see the new finding below).

**Rule-shape conflict, resolved.** Create and Update (and the GET/list schema text) say: "When type is "wday", the wday field is required and date must be omitted." and the mirror rule for `date`. The GET and list *example responses* (https://developer.calendly.com/api-docs/calendly-api/availability/get-user-availability-schedule.md, .../list-user-availability-schedules.md) show `{"type": "wday", ..., "wday": "sunday", "date": "2022-12-31"}`. The schema text and every write example agree, so the example is a documentation error. Rule: never send `date` on a `wday` rule, and ignore a stray `date` on a `wday` rule when reading. The probe should still confirm that real responses are clean. A second doc error: the Update "Set as default" example response shows `"default": false`; we don't change `default`, so it doesn't matter.

**New finding that affects the design.** Create says "Create an availability schedule for the authenticated user" (release note 2026-11-17). An admin PAT may therefore only create schedules for the admin's own account. PATCH on another member's schedule is unconfirmed. Treat the design as: PATCH the Clinician's existing schedule (read via `GET /user_availability_schedules?user=<uri>`); creating a schedule for a Clinician from an admin PAT is not assumed to work.

**Event type pages** (https://developer.calendly.com/api-docs/calendly-api/event-types/get-event-type.md, .../update-event-type.md):
- `PATCH /event_types/{uuid}` has no availability-schedule field. Its body covers active, name, color, description, duration, buffers, `period_type`, `max_booking_time`, `start_date`, `end_date`, `min_booking_time`, `locked_timezone` and locations. "`locked_timezone`: Changes only what invitees see. It does not change the host's time zone or an availability schedule."
- A schedule is attached to an event type only through `PATCH /event_type_availability_schedules`. Release note 2026-11-17: "In Named schedule mode, the Event Type's `availability_setting` must be `host`. If `availability_setting` is `all`, the API returns `400`."
- The booking window fields (`period_type`, `max_booking_time`, `min_booking_time`) are returned only by PATCH, not GET (release note 2026-12-15, https://developer.calendly.com/release-notes/2026/12/15.md), so we cannot read them back. They also cap how far ahead meeting times exist.
- Event type meeting limits (release note 2026-12-16, https://developer.calendly.com/release-notes/2026/12/16.md: `daily_limit`, `weekly_limit`, `monthly_limit`) and each host's own limits can make a host unavailable ("The limit that is reached first makes the host unavailable"), so Available Meeting Times can be fewer than the hours imply.

**Still unconfirmed (probe against the Owner's Calendly developer account, with credentials they supply):**
1. Whether an org-admin PAT can read and PATCH *another member's* schedule (the docs do not say; the create page says "authenticated user").
2. PAT expiry is not stated.
3. Which event type to use (D7); the docs give no guidance, only `type`, `kind` and `pooling_type` on `GET /event_types/{uuid}` to filter on.

## 2. Decisions

### D1. Fallback if availability cannot be written — *Decided (moot)*
Options: read-only Manage Availability with link to Calendly; full write. Choice: **full write**, since writes are supported. Manage Availability keeps its current behaviour. Contingency if a probe shows an admin PAT cannot write other members' schedules: per-Clinician OAuth (D5), not a read-only screen. No UI change is required by the Calendly design.

### D2. Master copy — *Decided (Owner)*
Options: Calendly; SchedulingService DB synced to Calendly. Choice: **Calendly**. Rationale: Calendly is the booking engine and has no availability webhooks, so a service-owned copy would drift silently. The SchedulingService stores no availability; it translates and proxies.

### D3. API contract (CTOP Setup Application ↔ SchedulingService) — *Proposed*
Maps 1:1 to `AvailabilityClient`; JSON, camelCase, shapes identical to `types.ts`.

| Client method | Endpoint | Notes |
|---|---|---|
| `loadAvailability()` | `GET /api/availability` | 200 `Availability` (`timeZone`, `weeklyHours[7]`, `dateSpecificHours[]`) |
| `saveAvailability(a)` | `PUT /api/availability` | Full replace (matches Save Availability). 204 on success. |
| `getMeetingTimes()` | `GET /api/availability/meeting-times` | 200 `MeetingTime[]`, computed server-side. |

Errors: RFC 9457 `application/problem+json` with `status`, `title`, `detail`, plus `errors` (field → messages) on 400/422. Codes: 400/422 validation (including past dates), 401/403 identity, 404 Clinician not mapped, 502 Calendly failure, 429 Calendly rate limit (pass `Retry-After`). The existing client treats any rejection as a failed save, so **no interface change is required**. Two small, optional additions for later: have the client reject with a typed error carrying field errors; and an optional date range argument to `getMeetingTimes()` if the range becomes configurable.

Service-side mapping to Calendly: `PUT` → find the Clinician's schedule, then `PATCH` it with `timezone` unchanged, 7 `wday` rules (disabled day → empty `intervals`) plus `date` rules from `dateSpecificHours`. Calendly-side date rules not in the payload are dropped, because a PATCH replaces all rules. Date-Specific entries in the past are filtered out before the PATCH, because Calendly rejects them.

### D4. Clinician authentication and own-availability enforcement — *Open (deferred by Owner)*
Not part of the current scope. No assumption is made about JWT, email lookup or a mapping table. The requirement stands: the service must resolve the caller to exactly one Clinician and never accept a Clinician identifier from the request body or query. The API above deliberately has no Clinician id in its routes, so any identity mechanism can slot in. To be decided in the backend integration phase.

### D5. Calendly credentials and clinician-to-Calendly mapping — *Partly decided*
- Credentials: **org-admin PAT** to start (Owner). Held in secret configuration (user-secrets locally, environment/secret store when deployed), bound to a typed options class in Infrastructure, never committed. Falls back to per-Clinician OAuth if probe item 1 above fails.
- Mapping (identifier, storage, provisioning): **Open**, tied to D4.

### D6. Time zone — *Proposed*
Calendly stores a time zone per schedule. `Availability.timeZone` is read from the Clinician's schedule and shown read-only (matches the Initiative constraint and the current UI). On save the service sends that same time zone unchanged; the UI cannot change it. Meeting times are converted from Calendly's UTC into that zone before being returned as `date` + "HH:mm". "Today" for the past-date rule is evaluated in that zone.

### D7. Available Meeting Times — *Approved; event type choice Open*
Calendly slots come from an event type, not from a schedule alone. Proposed: the Clinician's single active event type that uses the schedule (or one configured event type per environment), **today through today + 31 days** in one request, which is the documented maximum. Longer ranges would need chunked requests; not needed now. The start is set to now (not in the past). The Clinician's event type must use the Clinician's schedule (`availability_setting` = `host`); the integration reads this through `GET /event_type_availability_schedules` and does not rewrite the attachment. The event type's own scheduling rules (minimum notice, buffers, booking window, meeting limits) shape the result, so the slots can differ from raw hours; the UI already treats them as computed. Which event type to use stays open for the next wave.

### D8. End-to-end test strategy — *Decided in part (Owner)*
- Now: test Manage Availability for Weekly Hours and Date-Specific Hours scenarios; automated tests use mocked API responses where appropriate.
- After integration: verify save and retrieve against the Owner's Calendly developer account with its PAT (supplied locally, never committed).
- Run location (local vs CI/nightly): **Open**, not confirmed.
- Proposed boundary: an `ICalendlyClient` interface in Application, with a stub in `TestSupport` for unit and integration tests, so real-Calendly tests are a small separate set.

### D9. Effect on Manage Availability — *Decided*
None required by the Calendly design: the screen stays editable. Work is replacing the mock in `src/main.tsx` with an HTTP `AvailabilityClient`, and mapping API errors to the existing save-failure state.

## 3. Responsibilities by project (`SchedulingService/`)

| Project | Owns |
|---|---|
| `SchedulingService` (Api) | Minimal API endpoints from D3, problem-details mapping, request validation, identity plumbing (when D4 is decided). No Calendly knowledge. |
| `SchedulingService.Application` | Use cases (load, save, get meeting times), `ICalendlyClient` port, time-zone conversion, past-date filtering. |
| `SchedulingService.Domain` | Availability model (Weekly Hours, Date-Specific Hours, validation of start < end, one entry per day/date). |
| `SchedulingService.Infrastructure` | Calendly HTTP client (v2), rule translation, PAT options, retry/429 handling, error translation to Application exceptions. |
| `*.UnitTests`, `Infrastructure.IntegrationTests`, `TestSupport` | Domain/Application logic; HTTP-level tests against a stubbed Calendly; fake `ICalendlyClient`; opt-in real-account tests. |

## 4. Candidate vertical increments (suggestions, not Tasks)
1. **Admin-PAT probe (do this first):** with the Owner's developer account and a PAT they supply, confirm whether an org-admin PAT can read and PATCH another member's schedule, whether real responses omit `date` on `wday` rules, and PAT expiry. Record results, not code or tokens. Informs D5 (PAT vs per-Clinician OAuth); choosing the event type (D7) stays a separate open decision.
2. **Load real availability end to end:** `GET /api/availability` through Calendly (stubbed ID for the Clinician until D4), real `HttpAvailabilityClient`, Manage Availability showing it.
3. **Save Weekly Hours end to end:** `PUT` with `wday` rules and error handling.
4. **Save Date-Specific Hours end to end:** `date` rules and past-date handling.
5. **Available Meeting Times:** `GET meeting-times` and the UI display.
6. **View Availability screen** (read-only) reusing the load and meeting-times endpoints.
7. **Clinician identity and own-data enforcement:** after D4/D5-mapping decisions.
8. **Test pipeline:** real-account suite and CI placement once confirmed.
