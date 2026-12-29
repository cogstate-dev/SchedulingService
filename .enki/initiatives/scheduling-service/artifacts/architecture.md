# Scheduling Service: architecture

This document maps the [specification](./specification.md) onto the existing .NET 10 solution, using the [Calendly research](./calendly-research.md), and adds a `ui/` Storybook package modelled on the sibling `artifact-management/ui`.
It does not re-decide behaviour. Where a rule can't be built exactly as specified, it is listed in [§16](#16-decisions-and-open-questions) with options. Choices the specification and research leave to design are marked **provisional** and listed in [§15](#15-gaps-and-provisional-choices).

Capitalised terms (Clinician, Weekly Hours, Date-specific Hours, Time Range, Unavailable, Calendly Link, Change Attempt, Change Log, Clinician Timezone, Administrator) have the meanings in `.enki/docs/domain.md`.
Citations: **Spec W1, D2, R5, §7** are rules and sections of the specification. **Research §3.3 (P2 C1)** is a section of the Calendly research and the probe that produced the finding. [V] means verified with the temporary PAT, [D] means docs only, as in the research.
"AM architecture" is the sibling [artifact-management architecture](../../../../../artifact-management/.enki/initiatives/artifact-management/artifacts/architecture.md); what is reused from it is named where it is used and summarised in [§17](#17-what-is-reused-from-artifact-management).

## 1. Overview

```
 Storybook (ui/)  ──HTTP/JSON──►  Api  ─────────►  Application ─────────► Domain
 live + fixture stories            controllers,     HoursService            ClinicianHours, WeeklyHours,
 (a host app later)                problem details, ChangeLogService        DateSpecificHours, TimeRange,
                                   identity         CalendlyLinkService     HoursRules, ChangeLogEntry
                                      │             ports (abstractions)
                                      ▼                    ▲
                                Infrastructure ────────────┘ implements the ports
                                 Calendly adapter (HttpClient, credential provider, mapping, retries)
                                 SQL Server / EF Core: CalendlyLink, ChangeLogEntry
                                      │
                                      ▼
                                   Calendly API v2   (the source of truth for the hours)
```

Dependency direction is the solution's: **Api → Infrastructure → Application → Domain**. Only Api references Infrastructure, and only to compose it (`AddInfrastructure`). Calendly and persistence exist only in Infrastructure. The service has no reference to the UI and serves no UI files; the UI is a client of the REST contract ([§9](#9-rest-api), [§10](#10-the-ui-package)).

Principles
- **Calendly is the authority, OLAP holds no hours.** There is no hours table, cache or copy. OLAP stores two things: the Calendly Link and the Change Log. A failed save therefore has nothing to roll back ([§7.3](#73-why-a-failed-save-leaves-nothing-in-olap)). *(Spec §1 P1, P2)*
- **Rules live in Domain and Application, never in controllers or the adapter.** The adapter translates and transports; it decides nothing about what is valid.
- **One owner per rule.** Each specification rule has one module that owns it ([§13](#13-specification-rule--module)).
- **No mediator library.** Application exposes plain service classes; controllers call them directly (AM architecture §1).
- **Credentials are an Infrastructure detail.** Domain, Application and Api cannot tell a personal access token from a service account token or an OAuth app ([§6](#6-calendly-authentication)).
- **No Calendly ID is written in code or committed configuration.** User references live in the Calendly Link table, the organisation is read from the token's owner at runtime, the schedule is looked up per call ([§5.6](#56-no-hardcoded-calendly-ids)).

### 1.1 Project responsibilities

The scaffold already has the layer projects and folders; each folder named below exists with a `.gitkeep`.

| Project | Owns | Must not |
|---|---|---|
| **SchedulingService.Domain** (`Entities/`, `Enums/`, `Exceptions/`, `Rules/`) | `ClinicianHours`, `WeeklyHours`, `DayHours`, `DateSpecificHours`, `TimeRange`, `ClockTime`; `HoursRules` (all validation); `AvailabilityChange` (the four kinds of change and how each applies to the current hours); `CalendlyLink`; `ChangeLogEntry`; `ChangeOutcome`, `ChangeKind`; exceptions. | Do any I/O or reference any package. Know about Calendly's wire format. |
| **SchedulingService.Application** (`Abstractions/`, `Models/`, `Services/`, `Validators/`) | `HoursService`, `ChangeLogService`, `CalendlyLinkService`, the internal `ChangeAttempt` runner, `ClinicianAccessPolicy`; request and response models; FluentValidation request validators (shape and parsing only); the ports ([§4.2](#42-ports)). | Reference EF Core, HTTP, ASP.NET or Calendly. |
| **SchedulingService.Infrastructure** (`Calendly/`, `Configuration/`, `Persistence/`) | The Calendly adapter and everything for it ([§5](#5-the-calendly-adapter)), the credential provider ([§6](#6-calendly-authentication)), `SchedulingDbContext`, migrations, `CalendlyLinkStore`, `ChangeLogStore`, options and their validators. | Contain business rules. |
| **SchedulingService.Api** (`Controllers/`, `Filters/`, `Identity/`, `Middleware/`) | Controllers, DTO binding, `GlobalExceptionMiddleware`, `ProblemResponse`, caller identity, OpenAPI, CORS, composition root. | Contain authorization or validation beyond request shape. Reference any Calendly or credential type. |

The Api's sample `/weatherforecast` code in `Program.cs` is removed by the first slice.

## 2. Packages

| Project | Packages added (versions follow the scaffold's) |
|---|---|
| Application | `FluentValidation` (as AM) |
| Infrastructure | `Microsoft.EntityFrameworkCore.SqlServer` and `.Design`, `Microsoft.Extensions.Http.Resilience` (retry and timeout), `Microsoft.Extensions.Options` |
| Tests | as AM: xUnit, `Microsoft.AspNetCore.Mvc.Testing`, Testcontainers (integration only), EF Core InMemory (unit) |

Time comes from the BCL `TimeProvider`, so tests control "today".

## 3. Domain

All types are immutable and pure. Request values that fail a rule never become Domain objects that look valid.

### 3.1 Types

| Type | Meaning | Spec |
|---|---|---|
| `ClockTime` | A time of day as minutes from midnight, `0..1439` (`00:00` to `23:59`). Prints and parses as `HH:mm`. There is no `24:00`: **decided** — the day's last end is `23:59`, the form Calendly accepts, and `00:00` is a valid start ([§16](#16-decisions-and-open-questions) AD1). Amends Spec W1's "End may be `24:00`". | W1 |
| `TimeRange` | `Start`, `End` (`ClockTime`) with `Start < End`. **The step rule is not part of the type**, so an hours value Calendly holds off the 15-minute step (for example a Clinician who edited Calendly directly) can still be read and shown. | W1, R1, R4 |
| `DayHours` | An ordered list of `TimeRange` (sorted by start). Empty means Unavailable. | W2, W3 |
| `WeeklyHours` | Exactly seven `DayHours`, one per `DayOfWeek`. | W1–W5 |
| `DateSpecificHours` | `Date` (`DateOnly`) and a `DayHours` that replaces the weekly hours on that date. Empty means that date is Unavailable. | D1, D5 |
| `ClinicianHours` | `Timezone` (the text Calendly holds, shown as it is; **not used in any calculation**, [§16](#16-decisions-and-open-questions) AD2), `Weekly`, `DateSpecific` (unique by date, sorted), `Version` (an opaque `HoursVersion` from the adapter, [§5.5](#55-detecting-changes-made-elsewhere-and-the-stale-save-check)). The only thing Application passes around for "the hours". | R1 |
| `AvailabilityChange` | One abstract type with four sealed kinds: `ReplaceWeeklyHours(WeeklyHours)`, `AddDateHours(date, DayHours)`, `EditDateHours(date, DayHours)`, `RemoveDateHours(date)`. (`ChangeTimezone` is deferred with the rest of timezone handling, AD2.) Two members: `Validate(DateOnly today)` (checks that need no Calendly data, including the two date rules) and `ApplyTo(ClinicianHours current, DateOnly today)` (checks that need the current hours, then returns an `ApplyResult`, [§3.2](#32-hoursrules-validation-in-one-place)). `today` is passed in, and the **same value** goes to `Validate`, `ModifyAsync` and `ApplyTo`: the Application computes it once per request as `DateOnly.FromDateTime(timeProvider.GetLocalNow().DateTime)`, the server's date in its system timezone (AD2), so the Domain stays pure and has no clock. | W4, D2–D7, T4 |
| `CalendlyLink` | `ClinicianId`, `CalendlyUserRef` (the opaque Calendly user URI), `CreatedBy`, `CreatedOn`. | I1, I2 |
| `ChangeLogEntry` | See [§7.2](#72-change-log). Has a factory and no setters. | §8 |
| `ChangeOutcome` | `Saved`, `Refused`, `RejectedByCalendly`, `Failed`, `Unconfirmed`. Stored as a string. | §7, §8 |
| `ChangeKind` | `WeeklyHoursSet`, `DateHoursAdded`, `DateHoursEdited`, `DateHoursRemoved`. (`TimezoneChanged` joins when timezone change is built.) | §8 |

`CalendlyUserRef` is a string wrapper only so no other string can be passed by mistake; nothing in the Domain looks inside it.

### 3.2 `HoursRules`: validation in one place

`Rules/HoursRules.cs` is the only owner of the rules of Spec §4. `Validate()` and `ApplyTo()` of every change call it; no controller, validator or adapter repeats a rule. It returns a list of `RuleViolation(Field, Message)`; the messages are the specification's wording.

| Rule (Spec §4) | Check | Message |
|---|---|---|
| Overlap | Within one day (or date), sorted ranges where `next.Start < previous.End`. Touching (`Start == End`) passes. | "Thursday: 09:00-12:00 and 11:00-14:00 overlap." (day name or date, the two ranges) |
| End not after start | `End == Start`, and `End < Start` — which message applies to `End < Start` is deferred ([§16](#16-decisions-and-open-questions) OQ2) | "End must be later than start." |
| Crossing midnight | A range cannot cross midnight; a time past `23:59` can't be built | "A range cannot cross midnight. Enter 22:00-23:59 on Saturday and 00:00-02:00 on Sunday." (see OQ2 for when this one applies) |
| Step | `Start` is a multiple of 15 minutes; `End` is too, **or is `23:59`** (the day's last end, AD1) | "Times must be in 15-minute steps." |
| Empty day | Allowed. | — |
| Future limit | `date <= today.AddMonths(12)`, `today` = the date on the server's own clock in the system timezone (`TimeProvider.GetLocalNow()`, AD2) | "Dates can be set up to 12 months ahead (until 2027-12-29)." |
| Past dates | `date < today` refused for add, edit and remove | "Past dates cannot be changed." |
| Duplicate days or dates in a request | Two entries for one weekday or one date | "Thursday appears twice." (provisional wording) |

Unreadable times and dates ("Invalid input", Spec §4) are caught one step earlier by the Application request validators, which parse the strings and name the field ([§4.3](#43-validators)).

**State rules**, in `ApplyTo` because they need the current hours. `ApplyTo` **returns** an `ApplyResult` and never throws for a refusal: `Applied(after)`, `Violations(list of RuleViolation)` (the §4 rules; the API's `400 validation`), or `StateRefusal(Kind, Message)`, with `Kind` `DateHoursExist` (D2: adding a date that has hours, "Hours already set for 2027-03-09. Edit them instead.") or `NoDateHours` (D3, D4: editing or removing a date that has none, "No date-specific hours for that date."). The adapter turns a `StateRefusal` into `ModifyResult.RefusedByState` carrying the hours it read, so the runner can write `Before` and the API can return `current` ([§4.2](#42-ports)). Also here:  D7 (`ReplaceWeeklyHours` returns the current `DateSpecific` untouched), W5 and D5 (a `DayHours` of no ranges is Unavailable and stored as such, never as "no rule").

"Today" is the server's local date (AD2), so the two date checks need no Calendly data and run in `Validate(today)`, before any Calendly read. Timezone handling (Spec T1–T5) and daylight saving are **deferred**; there is no Domain code for them. Hours are wall-clock text that Calendly interprets in its own schedule timezone, which OLAP only displays.

### 3.3 Exceptions

`Domain/Exceptions` follows AM: `NotFoundException`, `ForbiddenException`, `ConflictException`, `UnauthenticatedException`, and `ValidationException` carrying `RuleViolation`s. They have no package dependencies. Two exceptions that carry Application models (`ChangeNotSavedException`, `CalendlyUnavailableException`) live in Application ([§4.4](#44-outcomes-to-exceptions)).

## 4. Application

### 4.1 Use cases

Plain services, one public method per use case. Each takes the signed-in `ICallerContext` (a port) and checks identity through `ClinicianAccessPolicy` before anything else.

| Service | Method | Does | Spec |
|---|---|---|---|
| `HoursService` | `GetAsync(clinicianId)` | Own-hours check → link lookup → `gateway.ReadAsync` → `ClinicianHoursView` (hours, `today`, `editableUntil`). Not a Change Attempt, so not logged. | R1, R3, I4–I6 |
| | `SaveWeeklyHoursAsync(clinicianId, basis, request)` | Change Attempt of kind `WeeklyHoursSet` | W1–W5, W4 |
| | `AddDateHoursAsync`, `EditDateHoursAsync`, `RemoveDateHoursAsync` | Change Attempts of kinds `DateHoursAdded`, `DateHoursEdited`, `DateHoursRemoved` | D1–D8 |
| `ChangeLogService` | `ListForClinicianAsync`, `ListAllAsync` | Reads Change Log entries by cursor; own entries, or all for an Administrator. Appends nothing. | L2 |
| `CalendlyLinkService` | `GetAsync`, `SetAsync`, `RemoveAsync`, `FindCalendlyUserAsync(email)` | Administrator-only link management. | I1–I3 |

`basis` is the `HoursVersion` the Clinician last saw (the `If-Match` header, [§9](#9-rest-api)).

**One owner of "run a Change Attempt".** The four change methods differ only in the `AvailabilityChange` they build and the entry fields they set; the sequence is written once in the internal `ChangeAttempt` runner:

1. `ClinicianAccessPolicy.EnsureOwn`. A Clinician changing another Clinician's hours is a Refused Change Attempt (Spec P4, §8, I6): the runner appends one row with outcome *Refused*, reason "You can only view and change your own hours.", `ClinicianId` and `ActorId` both the caller, `TargetClinicianId` the other Clinician, `Before = null`, and the request as received; then throws `ForbiddenException`. Nothing is read or sent to Calendly, and nothing is applied to either Clinician. Reads of another Clinician's hours, link or log are refused without a row (they are not Change Attempts).
2. Parse the request (validators, [§4.3](#43-validators)); an unreadable field becomes a Refused attempt.
3. `change.Validate(today)` (no Calendly data needed; `today` from `TimeProvider`, AD2). Failure → outcome *Refused*, nothing sent to Calendly.
4. `links.GetAsync(clinicianId)`. None → *Refused*, "Your OLAP account is not linked to Calendly. Contact an administrator." (I4)
5. `gateway.ModifyAsync(link, basis, change, today, beforeWrite, ct)` → `ModifyResult` ([§4.2](#42-ports)). `RefusedByRules` and `RefusedByState` both end the attempt as *Refused* with `Before` = the hours read, and carry `current` in the problem (`400`, `409 date-hours-exist` or `404 no-date-hours`, [§9.4](#94-problem-details)); no *Attempted* row is written for them. If it throws `CalendlyUnavailableException` (the read before the write failed, so nothing was sent), the runner records *Failed* with `Before = null` and continues at step 6 with a `Failed` result.
   The runner passes `ModifyAsync` a `beforeWrite` callback that appends the *Attempted* row ([§7.2](#72-change-log)); the gateway calls it after its checks pass and immediately before the write. **If the append fails, the write is not sent** and the attempt ends as *Failed* (decision AD3).
6. Append the final `ChangeLogEntry` (outcome and after values) with `changeLog.AppendAsync` ([§7.2](#72-change-log)). Attempts that ended before the write (steps 2–4, stale, state rules) have no *Attempted* row and get this one row only.
7. `Saved` → return the new `ClinicianHoursView`. Anything else → throw `ChangeNotSavedException` ([§4.4](#44-outcomes-to-exceptions)).

A Refused attempt in steps 2–4 records `Before = null` ([G7](#15-gaps-and-provisional-choices)).

### 4.2 Ports

In `Application/Abstractions`. Only these ports touch the outside; none mentions a credential, an endpoint or an HTTP type.

```csharp
public interface ICallerContext
{
    string ClinicianId { get; }        // the signed-in Clinician's OLAP Clinician ID
    bool IsAdministrator { get; }
}

public interface IAvailabilityGateway          // implemented by the Calendly adapter
{
    Task<ClinicianHours> ReadAsync(CalendlyLink link, CancellationToken ct);
    Task<ModifyResult>   ModifyAsync(CalendlyLink link, HoursVersion? basis, AvailabilityChange change,
                                     DateOnly today,                                           // the same value the runner gave Validate()
                                     Func<ClinicianHours, CancellationToken, Task> beforeWrite,   // appends the Attempted log row; a throw cancels the write
                                     CancellationToken ct);
}

public abstract record ModifyResult(ClinicianHours? Before)
{
    public sealed record Saved(ClinicianHours Before, ClinicianHours After) : ModifyResult(Before);
    public sealed record Stale(ClinicianHours Current) : ModifyResult(Current);                     // R5
    public sealed record RefusedByRules(ClinicianHours Before, IReadOnlyList<RuleViolation> Violations) : ModifyResult(Before);   // ApplyTo found rule violations: 400
    public sealed record RefusedByState(ClinicianHours Before, StateRefusalKind Kind, string Message) : ModifyResult(Before);  // D2 DateHoursExist: 409; D3/D4 NoDateHours: 404. Carries the hours read, so Before and `current` are known
    public sealed record RejectedByCalendly(ClinicianHours Before, string Reason) : ModifyResult(Before);   // §7 row 1
    public sealed record Failed(ClinicianHours? Before, string Reason, FailureKind Kind) : ModifyResult(Before); // §7 row 2
    public sealed record Unconfirmed(ClinicianHours? Before, ClinicianHours? Current, string Reason) : ModifyResult(Before); // §7 row 3
}

public interface ICalendlyUserDirectory                 // Administrator link lookup (I3)
{
    Task<IReadOnlyList<CalendlyUserMatch>> FindByEmailAsync(string email, CancellationToken ct);   // Uri, DisplayName
}

public interface ICalendlyLinkStore
{
    Task<CalendlyLink?> GetByClinicianAsync(string clinicianId, CancellationToken ct);
    Task<CalendlyLink?> GetByCalendlyUserAsync(CalendlyUserRef user, CancellationToken ct);
    Task AddOrReplaceAsync(CalendlyLink link, CancellationToken ct);      // refuses I2 clashes through unique indexes
    Task RemoveAsync(string clinicianId, CancellationToken ct);
}

public interface IChangeLogStore                         // append and read only: no update, no delete (L1)
{
    Task AppendAsync(ChangeLogEntry entry, CancellationToken ct);
    Task<ChangeLogPage> ListAsync(ChangeLogQuery query, CancellationToken ct);
}
```

A read failure (`ReadAsync`, or `ModifyAsync` unable to read) throws `CalendlyUnavailableException(kind)`, where kind is `Unreachable`, `Timeout`, `RateLimited`, `UserNotFound` (I5), `NotAuthorised` or `UnexpectedResponse`. The Application treats all of them as Spec R3 and the API maps them to one problem type; the kind drives the status code and operational logging only.

`ModifyAsync` takes the Domain `AvailabilityChange` and applies it inside the adapter's read-modify-write window (which is why it is a method on the port rather than a pure function in Application): the version check, the `ApplyTo` and the write then see the same read ([§5.4](#54-save-sequence)).

### 4.3 Validators

`Application/Validators` uses FluentValidation as AM does, for **shape only**: required fields, `HH:mm` and `YYYY-MM-DD` parsing, a seven-day array with distinct weekday names, field names in messages ("Invalid input: `weeklyHours.monday[0].start` is not a time"). They produce `ValidationException` with `RuleViolation`s; the rules of §3.2 are not duplicated in them.

### 4.4 Outcomes to exceptions

| Exception (Application) | Carries | Thrown when |
|---|---|---|
| `ChangeNotSavedException` | `ChangeOutcome`, reason, a `RefusalKind` (`Validation`, `DateHoursExist`, `NoDateHours`, `Stale`, `NotLinked`, `Forbidden`, `CalendlyRejected`, `CalendlyUnavailable(FailureKind)`, `Unconfirmed`; it picks the problem `type` and status), `errors[]` for `Validation`, `ClinicianHoursView? Current` | Any Change Attempt outcome except Saved: validation, state rule or stale refusal, Calendly rejection, failure, unconfirmed. Thrown **after** the Change Log entry is written. |
| `CalendlyUnavailableException` | `FailureKind` | A read of Calendly failed (Spec R3, I5). |

`GlobalExceptionMiddleware` (Api, [§9.4](#94-problem-details)) maps both, the Domain exceptions, and unhandled errors.

## 5. The Calendly adapter

`Infrastructure/Calendly/`. Everything in this section is Infrastructure-internal (`internal` types) except the public registration `AddCalendly` and the two port implementations, `CalendlyAvailabilityGateway` and `CalendlyUserDirectory`.

### 5.1 Components

| Type | Responsibility |
|---|---|
| `CalendlyClient` | Typed `HttpClient` wrapper: the four calls of [§5.2](#52-endpoints-used). Returns raw `JsonObject`s and a status, never Domain types. |
| `CalendlyAuthHandler` | `DelegatingHandler`: asks `ICalendlyCredentialProvider` for the token and sets `Authorization: Bearer`. Retries once with a refreshed token on a 401 if the provider supports it ([§6](#6-calendly-authentication)). |
| `ScheduleMapper` | Raw schedule ⇄ `ClinicianHours`, and building the `rules` array for a write ([§5.3](#53-mapping-to-and-from-calendly-rules)). The only code that knows the rule JSON. |
| `CalendlyTimeFormat` | Turns `ClockTime` into Calendly's `HH:mm` and back. No special cases: `23:59` and `00:00` are Calendly's own forms. |
| `CalendlyErrorTranslator` | Calendly status and body → outcome and plain-words reason ([§5.7](#57-error-translation)). |
| `CalendlyAvailabilityGateway` | Implements `IAvailabilityGateway`: the read and the read-modify-write sequence, the per-user lock, the read-back. |
| `HoursVersionCalculator` | The `HoursVersion` of a raw schedule ([§5.5](#55-detecting-changes-made-elsewhere-and-the-stale-save-check)). |
| `CalendlyUserDirectory` | Implements `ICalendlyUserDirectory`: finds a Calendly user by email in the token owner's organisation. |
| `CalendlyOptions` + validator | `Calendly:BaseUrl`, timeouts, retry limits; `Calendly:AccessToken` is read by the credential provider, not here. |

### 5.2 Endpoints used

| # | Calls | Used for | Research |
|---|---|---|---|
| E1 | `GET /user_availability_schedules?user=<user uri>` | Read the Clinician's hours; find the schedule to write; read back after a write. The user URI comes from the Calendly Link. The default schedule (`default: true`) is used. Needs `availability:read`. | §3.1, §3.2 [V] (P1) |
| E2 | `PATCH /user_availability_schedules/{uuid}` with `rules` or `timezone` | Save Weekly Hours or Date-specific Hours (`rules`, the whole list); change the timezone (`timezone` only). Needs `availability:write`. | §3.1, §3.4 [V] (P2, P3); scope [D] |
| E3 | `GET /users/me` | Once per process, to learn the token owner's organisation (`current_organization`) for E4, and for the Development link seeding ([§11.3](#113-first-run-and-development-linking)). Needs `users:read`. | §5 [V] (P1) |
| E4 | `GET /organization_memberships?organization=<org uri>&email=<email>` | Administrator link lookup (Spec I3, open question 7). Needs `organizations:read`. The email is used only for this request: not stored, not logged. | §5 [V] (P1) |

Not used, and the design needs no result from them: event types and `event_type_availability_schedules` (the hours live on the schedule, Research §3.2; whether event types follow it is checklist item 12: a verification, which if it fails means the adapter writes through the event-type endpoint instead, [§6.3](#63-what-the-service-account-check-can-change)), schedule `POST` and `DELETE` ([D]; not needed), webhooks (none exist for schedules, Research §6).

Every call is `async`, takes a `CancellationToken`, and sends `Accept: application/json`. The response cookie (Research §8, §12 item 14) is ignored: the handler uses no cookie container.

### 5.3 Mapping to and from Calendly rules

Calendly stores weekly and date hours as one `rules` list (Research §3.2, §3.4). The adapter never makes Domain code reason about it.

**Read (raw schedule → `ClinicianHours`)**

| Calendly | Domain | Research |
|---|---|---|
| `timezone` | `ClinicianHours.Timezone`, text only, displayed (AD2) | §3.2 [V] |
| `rules[type=wday]`, `intervals` | `WeeklyHours[day]`; a weekday with `intervals: []` or no rule is Unavailable | §3.2 [V] (P1, P2 A6) |
| `rules[type=date]` with `date >= today` | `DateSpecificHours`; `intervals: []` is an Unavailable date | §3.2 [V] (P2 A3) |
| `rules[type=date]` with `date < today` | Not shown (Spec §4: past dates read-only and not listed) | §3.4 [open] |
| `"HH:mm"` end `23:59`, start `00:00` | Shown as they are | §3.3 [V] (P3 H1 to H3) |
| Zero-length interval (Calendly accepts `12:00-12:00`) | Dropped; it holds no available time ([G9](#15-gaps-and-provisional-choices)) | §3.3 [V] (P2 C3) |
| Two `date` rules for one date (Calendly accepts them) | Both shown merged for that date ([G9](#15-gaps-and-provisional-choices)) | §3.3 [V] (P3 H5) |

`today` is the server's local date (AD2). Intervals are sorted by start (Calendly returns them in the order sent, Research §3.3 (P3 H4)).

**Write (`ClinicianHours` after the change → `rules`)**: the new rules list is built from the **freshly read raw schedule**, not from a re-serialised Domain model, so rules the Domain didn't touch go back exactly as Calendly holds them (this is how D7, "changing Weekly Hours never touches Date-specific Hours", holds even for rules the Domain can't represent):

| Change | `rules` sent |
|---|---|
| `ReplaceWeeklyHours` | Seven new `wday` rules, exactly one per weekday (Calendly refuses anything else, Research §3.3 (P2 C7)) + every raw `date` rule from the read |
| `AddDateHours`, `EditDateHours` | The raw `wday` rules + the raw `date` rules with that date's rule(s) replaced by one new rule (`intervals: []` for Unavailable) |
| `RemoveDateHours` | The raw `wday` rules + the raw `date` rules without that date |
| *(Timezone change: deferred, AD2. When built it sends `{"timezone": "<iana>"}` only; Calendly keeps the wall-clock text, Research §3.3 (P2 E2) [V].)* | |

In all `rules` writes, raw `date` rules **dated before today** are left out: Calendly refuses a rule dated before yesterday (Research §3.3 (P2 C8)) and resending a stale one would fail the whole save. They are in the past and already not shown ([G10](#15-gaps-and-provisional-choices)). Weekly sends the seven weekdays even when empty (`intervals: []`).

### 5.4 Save sequence

`CalendlyAvailabilityGateway.ModifyAsync(link, basis, change)`:

1. Take the per-user lock ([§5.5](#55-detecting-changes-made-elsewhere-and-the-stale-save-check)).
2. **Read** (E1). Failure → throw `CalendlyUnavailableException` (nothing was attempted; the Change Log row is written by the caller as *Failed*).
3. **Stale check**: `HoursVersionCalculator(raw) != basis` → `Stale(current)` (Spec R5). Nothing written.
4. `change.ApplyTo(current, today)`, where `today` is the parameter of `ModifyAsync`: the same server-local date the runner passed to `Validate(today)` (AD2), so the two never disagree. `Violations` → `RefusedByRules(current, violations)`; `StateRefusal` → `RefusedByState(current, kind, message)`. Nothing is written in either case.
5. Build the new body from the raw schedule ([§5.3](#53-mapping-to-and-from-calendly-rules)); call `beforeWrite(before)` (the *Attempted* log row; if it throws, return `Failed` and **send nothing**); **write** (E2).
6. Interpret the answer ([§5.7](#57-error-translation)): a `200` → continue; a `4xx` refusal that is Calendly's verdict on the change → `RejectedByCalendly`; `401`, `403`, `404` and an exhausted `429` (all refused before processing) → `Failed`; **any `5xx` answer, or no answer at all** (timeout, connection dropped) → go to step 8. A 5xx can't be told from an outage by status, and only the overlap 500 is known to leave the schedule unchanged (Research §4.2, P2 C1, D1).
7. **Read back** (E1). Success → `Saved(before, after)` where `after` is what Calendly holds (Spec R2). Read-back failure → `Unconfirmed` ("answer received, result not confirmed").
8. A 5xx answer or no answer to the write: read back once. A 5xx is treated exactly like a lost answer. If Calendly now holds the requested rules (the change landed) → `Saved`. If it holds what it held before → `Failed`. If the read-back fails, or shows something else → `Unconfirmed`. This is Spec §7 row 3 ("answer lost, read-back fails") made concrete.

Number of Calendly calls: a view is **1**, a save is **3** (read, write, read-back).

### 5.5 Detecting changes made elsewhere, and the stale-save check

Research §6 [V]: the schedule has no `updated_at`, an `ETag` that changes with the rules and timezone, and `PATCH` **ignores** `If-Match`. So:

- `HoursVersion` is an opaque string the adapter computes: the SHA-256 of the schedule's canonical content (timezone, every rule including the ones the Domain doesn't model, intervals sorted). It changes exactly when what Calendly holds changes, and doesn't depend on any header. It is sent to the client as the `ETag` and `version` of every hours response ([§9](#9-rest-api)).
- A save is refused when the version read just before the write differs from the version the Clinician saw (Spec R5). The window between that read and the `PATCH` is not closed by Calendly (it ignores `If-Match`); it is shrunk, not removed ([G11](#15-gaps-and-provisional-choices)).
- **Per-user lock.** A `KeyedAsyncLock` keyed by the Calendly user URI serialises `ModifyAsync` calls for one user inside one service instance, so two of the Clinician's own requests can't overwrite each other. It does not cover two service instances ([OQ7](#16-decisions-and-open-questions)).
- If checklist item 8 shows Calendly enforces `If-Match` later, the adapter also sends it (one line in E2); nothing else changes.

### 5.6 No hardcoded Calendly IDs

| ID | Where it comes from |
|---|---|
| Calendly user URI | The Calendly Link row of the Clinician (`CalendlyLink.CalendlyUserRef`), set by an Administrator or, in Development, from `GET /users/me` ([§11.3](#113-first-run-and-development-linking)). |
| Organisation URI | `GET /users/me` → `current_organization`, read once per process. |
| Schedule UUID | Read from E1 on every call and not stored. A user with several schedules is served their default one; none → `CalendlyUnavailableException(UnexpectedResponse)` ([G9](#15-gaps-and-provisional-choices), checklist item 12). |
| Event type URIs | Not used. |
| Base URL | `Calendly:BaseUrl` (default `https://api.calendly.com`). |

Test fixtures use made-up URIs (`https://api.calendly.com/users/FIXTURE-1`) that exist only in test projects.

### 5.7 Error translation

`CalendlyErrorTranslator` is the one place Calendly's status and body become an outcome. The reason strings use Calendly's `details[].message` and `parameter` (and `required_scopes`); `context.value` and every header are dropped; a reason is cut at 300 characters; no credential can reach it.

| Calendly answer | Source | Read path | Write path (outcome → Spec §7 row) |
|---|---|---|---|
| `200` | Research §4.1 [V] | ok | Saved (after read-back) |
| `400` invalid argument | §4.1 [V] | `UnexpectedResponse` (the service sent a bad request: a defect) | **Rejected by Calendly**, reason from `details`, for example "rules[7].intervals[0].to: is in invalid format" (translated to plain words where known, [G12](#15-gaps-and-provisional-choices)) |
| `401` token invalid, expired, revoked | §4.1 [V], §12 item 15 | `NotAuthorised` | **Failed**. Operational error log, no Clinician-facing detail. A refreshing provider gets one retry first |
| `403` insufficient scope, or no right to this user | §4.1 [V] | `NotAuthorised` | **Failed**, as 401. The log notes `required_scopes`. Whether a service credential gets this for another user's schedule is checklist item 1 |
| `403` `feature_not_in_plan`, `field_locked` | §4.1 [D] | `NotAuthorised` | **Rejected by Calendly** with Calendly's message (it is Calendly's refusal of this change) |
| `404` unknown schedule UUID | §4.1 [V] (P1, P2 G2) | `UserNotFound` | **Failed** (`UserNotFound`) |
| Deleted or unknown **user** (E1 with `user=<uri>`: a 404, a 403, a 400 or an empty collection) | **[D], assumed, not probed.** The research verified 404 only for an unknown schedule UUID. Treated as `UserNotFound` (Spec I5) for a 404 or an empty collection; any other status falls to its own row. Re-checked by item 16 of [§6.3](#63-what-the-service-account-check-can-change) | `UserNotFound` or per row | **Failed** (`UserNotFound`) |
| `429` | §4.1, §8 [D] | retry, then `RateLimited` | retry, then **Failed** (`RateLimited`) |
| `500` (including the overlap case) | §4.1 [V] (P2 C1, D1) | retry reads, then `UnexpectedResponse` | **Read back, then Saved, Failed or Unconfirmed** ([§5.4](#54-save-sequence) step 8). The overlap 500 left the schedule unchanged in every probe, so it normally ends *Failed*; OLAP's own overlap check makes that cause unreachable anyway. A 500 can't be told from an outage by status (Research §4.2) |
| other `5xx`, `424` | §4.1 [D] | `UnexpectedResponse` | **Read back, then Saved, Failed or Unconfirmed**, as `500`. Not probed |
| Timeout, connection error, TLS error | — | `Timeout` / `Unreachable` | Before the write was sent → **Failed**. After → step 8 of [§5.4](#54-save-sequence) |
| Unparseable body, or a shape the mapper can't read | — | `UnexpectedResponse` | **Failed** (or **Unconfirmed** if the write was acknowledged) |

### 5.8 Retries, timeouts and rate limits

Calendly's limit is **per token owner**: 500 requests per minute on paid plans and 50 on Free, so every Clinician's calls share one bucket if one token serves everyone (Research §8 [D]; the temporary account showed 50 [V]). A view costs 1 call and a save costs 3, so 50 per minute serves roughly 16 saves a minute across all Clinicians. This is recorded as a risk, not solved here; checklist item 6 sets the real number.

`Microsoft.Extensions.Http.Resilience` on the `HttpClient`:

| Call | Timeout | Retries |
|---|---|---|
| E1, E3, E4 (reads) | 10 s per attempt | Up to 2 retries with jittered backoff on connection errors, timeouts, `500/502/503/504`; on `429` wait `Retry-After` if present, else `X-RateLimit-Reset` seconds, but at most 5 s, then give up (a Clinician is waiting) |
| E2 (the `PATCH`) | 15 s | **429 only**, same wait, 1 retry: a 429 is a refusal before processing, so retrying can't write twice (the write replaces the whole rule set, so even a repeat would be identical). **Never** retried on a timeout or 5xx: the answer is unknown and [§5.4](#54-save-sequence) step 8 resolves it by reading, not by resending. |
| Whole `ModifyAsync` | 30 s | none |

The 30 s is a hard cap on the whole call, shared by every step. If the write hangs (its own 15 s timeout elapses with no answer) the read-back of [§5.4](#54-save-sequence) step 8 has only what is left of the 30 s; if the read-back doesn't fit in that time, or fails, the outcome is *Unconfirmed* ("We could not confirm whether this was saved. Reload to see your current hours."), never *Saved* or *Failed*.

The adapter reads `X-RateLimit-Remaining` and logs a warning below 10% of `X-RateLimit-Limit`. There is no client-side throttle in the first release. 429 behaviour was never observed (Research §9); the table above is the [D] reading of the docs and is re-checked by checklist item 6. All of this is inside `CalendlyClient` and its resilience pipeline.

## 6. Calendly authentication

### 6.1 The abstraction

```csharp
// SchedulingService.Infrastructure/Calendly/Authentication — internal
internal interface ICalendlyCredentialProvider
{
    // `onBehalfOf` is the Calendly user the request is for. A provider with one token ignores it.
    ValueTask<string> GetAccessTokenAsync(CalendlyUserRef? onBehalfOf, CancellationToken ct);
    // Called after a 401. Returns true if a different token is now available (so the call may be retried once).
    ValueTask<bool> RefreshAsync(CalendlyUserRef? onBehalfOf, CancellationToken ct);
}
```

| Implementation | When | What it does |
|---|---|---|
| `ConfiguredTokenProvider` | Now (temporary PAT) and for a **service account user's token** | Reads `Calendly:AccessToken` through `IOptionsMonitor<CalendlyCredentialOptions>`; `RefreshAsync` returns false. The two cases differ only in the value of the key. |
| `OAuthAppTokenProvider` | Later, if the OAuth app is chosen | Takes `Calendly:AccessToken` as its first access token, with `Calendly:OAuth:ClientId`, `ClientSecret`, `RefreshToken`; refreshes at `auth.calendly.com/oauth/token` (Research §7 [D]), keeps the rotated tokens in an Infrastructure-owned store, `RefreshAsync` returns true after a refresh. |

`AddCalendly()` registers `OAuthAppTokenProvider` when `Calendly:OAuth:ClientId` is set and `ConfiguredTokenProvider` otherwise. `CalendlyAuthHandler` is the only consumer. `onBehalfOf` reaches it through `HttpRequestMessage.Options`, set by `CalendlyClient`; this keeps the provider usable per Clinician without a change to the handler or the port ([§6.3](#63-what-the-service-account-check-can-change)).

Configuration of the credential

| Key | Meaning | Where it lives |
|---|---|---|
| `Calendly:AccessToken` | The credential. Generic: the same key whether it is the temporary PAT, the service account's token, or an OAuth access token. Required; a missing or blank value stops startup with a message that names the key and never a value. | Never in a committed file. [§6.4](#64-supplying-the-credential-locally) for local runs; the deployment's secret store otherwise. |
| `Calendly:BaseUrl` | `https://api.calendly.com` | `appsettings.json` |

Guards
- `CalendlyCredentialOptions.ToString()` and its logging redact the token. `CalendlyAuthHandler` logs nothing about the header; the `HttpClient` log is configured without headers.
- A unit test in `Infrastructure.UnitTests` fails the build if any committed `appsettings*.json` or `launchSettings.json` defines `Calendly:AccessToken` or any `Calendly:OAuth:*` secret.
- The token is never in a Change Log reason, an API response, a problem detail or the browser: only the service holds it; the UI never receives it.

### 6.2 Proof that nothing outside Infrastructure changes

| Project | What it knows about auth | Switching PAT → service account token | Switching → OAuth app (one organisation-level token) |
|---|---|---|---|
| Domain | Nothing | none | none |
| Application | Nothing. `IAvailabilityGateway`, `ICalendlyUserDirectory` take a `CalendlyLink` or an email, never a credential | none | none |
| Api | Nothing. It calls `AddInfrastructure(configuration)` and `ICallerContext` is the **caller's** identity, a different thing | none | none |
| Infrastructure | `ICalendlyCredentialProvider`, `ConfiguredTokenProvider`, `CalendlyAuthHandler`, options | value of `Calendly:AccessToken` | add `OAuthAppTokenProvider` and its options; `AddCalendly` selects it by configuration |
| `ui/` | Nothing | none | none |

**The limit of the claim.** "None" in the OAuth column holds for one organisation-level token. Getting that first token needs a one-time authorisation (a code exchange) that an administrator can do outside the service, handing the result in as configuration; the provider only refreshes it. **Per-Clinician OAuth consent is different**: each Clinician would have to authorise through a redirect and callback, which needs an Api endpoint and a UI step, so it does change code outside Infrastructure ([OQ9](#16-decisions-and-open-questions), [§6.3](#63-what-the-service-account-check-can-change) items 1 and 2). The no-change claim covers the PAT, the service account token and a single organisation-level OAuth app; it does not cover per-Clinician consent.

The claim is tested, not only stated. `Infrastructure.UnitTests` has an architecture test that no type outside `SchedulingService.Infrastructure` references anything in `SchedulingService.Infrastructure.Calendly.Authentication`, and none has a member named `*Token*`, `*Credential*` or `*Pat*` apart from the caller's bearer token in `Api/Identity` (which is the Clinician's token for this service, not Calendly's).

### 6.3 What the service-account check can change

The research marks these for re-verification with the service account (Research §9, §12). Each row says what the design does with the outcome and where the change would land. Items 1 to 4 are the ones the research says decide the design.

| Checklist item | If it comes out this way | Change needed | Outside Infrastructure? |
|---|---|---|---|
| 1. Service credential **writes** another user's schedule | Yes | none | No |
| | No, only the owner's own token can write it | A provider that returns a per-Clinician token (`onBehalfOf` is already passed) plus the Clinician's one-time consent to obtain it | **Yes: the consent step** (an authorise redirect and callback, so an Api endpoint and a UI step). Using stored per-Clinician tokens is Infrastructure-only; getting them is not. This is the one outcome the design can't contain ([OQ9](#16-decisions-and-open-questions)). |
| 2. Read another user's schedule | No | Same as above (reads fail too) | As above |
| 3. Minimum scopes and rights; 401 and 403 bodies | A scope is missing or the bodies differ | The scope set is a deployment fact; `CalendlyErrorTranslator` rows change | No |
| 4. Find a Clinician by email in the organisation | Not allowed for the service account | `CalendlyUserDirectory` fails; link lookup by email is replaced by an Administrator pasting the Calendly user URI, which endpoint 12 already accepts as `calendlyUserUri` ([§9.3](#93-change-log-and-link-endpoints)) | No for the adapter; the lookup field is optional in the Administrator screen |
| 5. Plan features, locked fields | `feature_not_in_plan` or `field_locked` appears on schedules | Translator row: reason text | No |
| 6. Rate limit, 429 body and `Retry-After` | Different numbers or headers | `CalendlyOptions`, resilience pipeline | No |
| 7. Overlap returns 500; valid plus invalid mix | Status differs | Translator row. OLAP validates overlaps first anyway | No |
| 8. ETag and `If-Match` | `If-Match` is now enforced | Send `If-Match` in E2 as well ([§5.5](#55-detecting-changes-made-elsewhere-and-the-stale-save-check)) | No |
| 9. Past date rules | Calendly returns them, or doesn't refuse resending them | `ScheduleMapper` drop rule ([§5.3](#53-mapping-to-and-from-calendly-rules)) | No |
| 10. Daylight saving (Spec T3) | **Deferred with timezone handling (AD2).** Not verified in S9 | A change would stay in `ScheduleMapper` and the `HoursRules` messages; it is a specification question first, taken up when timezone handling is built | No |
| 11. Timezone change keeps wall-clock text for date rules and several ranges | **Deferred with timezone handling (AD2).** Not verified in S9 | The timezone-change write in `CalendlyAvailabilityGateway`, when it is built | No |
| 12. Event types follow the written schedule; several schedules per user | They don't, or there are several | Schedule choice in the adapter; if event types don't follow, a different write endpoint (E2 for event-type availability, Research §3.1 [D]) | No |
| 13. Delete and create of schedules | Needed (a user with no schedule) | A `POST` in the adapter | No |
| 14. Cookie | The service must keep it | Handler cookie setting | No |
| 15. Token expiry and revocation | Tokens expire (OAuth) | `OAuthAppTokenProvider` ([§6.1](#61-the-abstraction)) | No |
| 16. *(added by this document; not in the research checklist)* What Calendly returns for a **deleted or unknown Calendly user**: `GET /user_availability_schedules?user=<uri>`, and `PATCH` on a schedule that belonged to a deleted user (status, body, or an empty collection) | Not a 404, or an empty collection | The `UserNotFound` mapping in `CalendlyErrorTranslator` (Spec I5 depends on it) | No |

### 6.4 Supplying the credential locally

The token lives in the **environment of one terminal process**, typed at a prompt. It is never written to the repository, a file, user secrets, the registry, or the user or machine environment variables.

```powershell
# In the terminal that will run the API (PowerShell). Nothing here is saved.
$secure = Read-Host 'Calendly access token' -AsSecureString
$env:Calendly__AccessToken = [System.Net.NetworkCredential]::new('', $secure).Password
dotnet run --project SchedulingService/SchedulingService.Api --launch-profile http
```

- `Calendly__AccessToken` is the environment-variable form of the configuration key `Calendly:AccessToken`, so nothing in the code names a variable. Assigning with `$env:` changes the current process and its children only; closing the terminal discards it.
- The prompt (`Read-Host -AsSecureString`) keeps the value out of PowerShell's command history, which **is** saved to disk (PSReadLine's `ConsoleHost_history.txt`) if the token is typed inside a command. Never write `$env:Calendly__AccessToken = 'abc…'`.
- Do not use `setx`, `[Environment]::SetEnvironmentVariable(…, 'User' or 'Machine')`, `dotnet user-secrets set Calendly:AccessToken`, `launchSettings.json`, or an `.env` file. (`*.env` is already ignored by `.gitignore`, but ignoring is not the control; not writing it is.)
- The Storybook terminal needs no Calendly token: the browser never sees it. It needs the separate `NPM_TOKEN` to install packages ([§11](#11-running-locally-and-validation)).
- Slice 1 ships `scripts/Use-CalendlyToken.ps1`, to be **dot-sourced** (`. .\scripts\Use-CalendlyToken.ps1`) so the variable lands in the caller's session. It contains the three lines above and no secret.
- If the token is missing, startup stops with `Calendly:AccessToken is not set. Set the Calendly__AccessToken environment variable for this terminal session; see the README.` API tests (`WebApplicationFactory`) supply a dummy `Calendly:AccessToken` through `ConfigureAppConfiguration` so the startup check passes, and replace `IAvailabilityGateway` so no call is made; Infrastructure unit tests build the options directly. Only the Live tests need a real token.

## 7. Persistence

### 7.1 Store and what it holds

SQL Server with EF Core, as the sibling does (AM architecture §3, DR-1); provisional ([DR-1 below](#dr-1-sql-server-and-ef-core)). Connection string `ConnectionStrings:SchedulingDb`, supplied by user-secrets or environment variable (AM conventions; it holds no Calendly credential). Migrations live in Infrastructure; EF Core types never leave it (AM Task 040).

| Table | Columns | Keys and constraints |
|---|---|---|
| `CalendlyLink` | `ClinicianId` nvarchar(64) · `CalendlyUserUri` nvarchar(200) · `CreatedBy` nvarchar(64) · `CreatedOn` datetime2 · `RowVersion` | PK `ClinicianId`; **unique index on `CalendlyUserUri`** (Spec I2, both directions of one-to-one) |
| `ChangeLogEntry` | See [§7.2](#72-change-log) | PK `Id`; no update, no delete |

There is **no table of hours**. Calendly holds them.

### 7.2 Change Log

Store: the `ChangeLogEntry` table, written only through `IChangeLogStore.AppendAsync` (Spec §8, L1).

| Column | Type | Meaning |
|---|---|---|
| `Id` | bigint identity | Entry order. Also the paging cursor. |
| `ClinicianId` | nvarchar(64) | Whose hours (the OLAP Clinician ID). |
| `ActorId` | nvarchar(64) | Who made the change. The Clinician today; kept separate because the specification names "who made the change" as its own fact. |
| `TargetClinicianId` | nvarchar(64), null | Set only on a Refused attempt on another Clinician's hours (Spec I6): the Clinician whose hours were named. The row is filed under the caller's own `ClinicianId` (so it appears in the caller's log and an Administrator's), never in the target's. |
| `OccurredOnUtc` | datetime2 | The time of the attempt (`TimeProvider`). |
| `Kind` | nvarchar(32) | `ChangeKind`: weekly, or date add, edit, remove, or timezone. |
| `TargetDate` | date, null | The date, for the three date kinds. |
| `BeforeJson` | nvarchar(max), null | The hours as read from Calendly at the time. `null` when nothing was read (see below). |
| `RequestedJson` | nvarchar(max) | What the Clinician asked for, as received (the request values), so even unreadable input is recorded. |
| `AfterJson` | nvarchar(max), null | What Calendly holds after a save (Spec R2). `null` unless Saved or, for Unconfirmed, what a read-back showed. |
| `AttemptId` | uniqueidentifier | Ties the *Attempted* row and the final row of one Change Attempt together. Rows of attempts that never reached the write have only the final row. |
| `Outcome` | nvarchar(24) | `Attempted` (written just before the Calendly write), or the final `Saved`, `Refused`, `RejectedByCalendly`, `Failed`, `Unconfirmed`. A string column: a new outcome needs no migration, only a check constraint edit. |
| `Reason` | nvarchar(500), null | The validation message, or Calendly's reason; null for Saved. No credential, no header, no raw body. |
| `CorrelationId` | uniqueidentifier | The request's correlation id, to find the operational log of the same call. |

Index `(ClinicianId, Id desc)` for the own-entries read and `(OccurredOnUtc)` for any later retention job.

**When it is written.** *Decided (AD3): no save happens if logging fails.* A Change Attempt that reaches the Calendly write is logged in two appended rows, so the log is written **before** the save and can block it:
1. The *Attempted* row (before values and requested values, no outcome yet), appended just before the write is sent. If this append fails, nothing is sent to Calendly.
2. The final row (outcome, reason, after values), appended once the outcome is known and before the response is built.

Reads of the log (`ChangeLogService`, the API and the UI) show **one entry per attempt**: the final row if there is one. An *Attempted* row with no final row (the process died, or the second append failed after a save) is shown as outcome *Unconfirmed*, with the reason "The result was not recorded." Attempts that end before any write (validation, state rules, not linked, stale) are one row with their final outcome. The final-row table:

| Outcome | Before | After | Written |
|---|---|---|---|
| Saved | read before the write | read back | after the read-back |
| Refused (validation, state rule, not linked, stale) | the read if one happened, else `null` | `null` | before any write was attempted |
| RejectedByCalendly | read before the write | `null` | after Calendly's answer |
| Failed | read if it succeeded, else `null` | `null` | after the failure |
| Unconfirmed | read before the write | what a read-back showed, if any | after the failed confirmation |

**Append-only is enforced twice.** The port has no update or delete. In the database, the migration adds an `INSTEAD OF UPDATE, DELETE` trigger that raises an error, and the service's database user is granted `INSERT` and `SELECT` only. Retention (Spec L3, 7 years) deletes nothing in this release: the entries stay, which satisfies "kept 7 years"; a retention job would need its own privileged role ([G13](#15-gaps-and-provisional-choices)).

**Read access (L2).** `ChangeLogService` filters by `ClinicianId = caller` unless `IsAdministrator`. The check is in the service, not in a query a caller can influence.

**A Change Log write that fails.** Before the save: nothing is saved; the attempt ends as *Failed* ("The change could not be saved. Nothing was changed. Try again."), and the failure is logged operationally. After the save (the final-row append fails): the save stands, because Calendly can't be rolled back; the response reports what Calendly holds, the failure is logged operationally with the correlation id and the entry's content and alerts operations, and the log shows the attempt as *Unconfirmed* as above. Only this second case leaves a save with a weaker record, and the *Attempted* row still shows it was tried.

### 7.3 Why a failed save leaves nothing in OLAP

1. OLAP stores no hours, so no hours state exists that could be left half-changed (Spec §1 P2).
2. The only writes in OLAP during a Change Attempt are the Change Log rows, a record **of the attempt**, not a copy of the change (Spec L4). The final row holds `AfterJson = null` unless Calendly confirms.
3. The service holds no pending state across requests: no queue, no retry job, no "will try again". A refused, failed or unconfirmed attempt is simply finished and logged. If the log can't be written first, the save isn't made at all.
4. The screen shows what Calendly holds: the problem details carry `current` hours when known, and the UI re-reads otherwise ([§9.4](#94-problem-details)).
5. A whole-week save is one `PATCH` that Calendly applies in full or not at all (Research §4.2 [V]); and the service never splits a week into several writes. What is *not* atomic is several Change Attempts in one sitting, each of which is its own save (Spec D6).

## 8. Clinician identity

- **Who the caller is.** `ICallerContext` (a port, Application) gives `ClinicianId` and `IsAdministrator`. **Authentication and authorization are not implemented in this wave** (decided, AD5). The Api's `HeaderCallerContext` (the placeholder AM also started with) reads the caller from two request headers, `X-Clinician-Id` and `X-Administrator: true`, so the Storybook screens can act as a Clinician, an unlinked Clinician or an Administrator by changing the headers the host sends. It is registered only when the environment is Development and the service refuses to start otherwise, so the placeholder can't reach a higher environment. Replacing it with a real identity provider changes only the Api's `ICallerContext` implementation. The ownership, Administrator and Change Log rules below are real and tested against this port; what is deferred is proving who the caller is.
- **Own hours only (I6).** Every hours route carries `{clinicianId}`; `ClinicianAccessPolicy.EnsureOwn` compares it with `ICallerContext.ClinicianId` and throws `ForbiddenException("You can only view and change your own hours.")` before any link lookup or Calendly call. An Administrator is **not** exempt for hours: Administrators manage links and read logs, not hours (Spec §9 I3, L2).
- **Calendly Link (I1–I5).** `CalendlyLink` joins one OLAP Clinician ID to one Calendly user URI; the unique indexes ([§7.1](#71-store-and-what-it-holds)) enforce I2 and `CalendlyLinkService` turns a clash into "That Calendly user is linked to another clinician." (409). Only Administrators write links (`ClinicianAccessPolicy.EnsureAdministrator`). No link → the Spec I4 message and nothing else. A link whose user no longer exists in Calendly produces `CalendlyUnavailableException(UserNotFound)`, shown as the R3 error (I5); an Administrator relinks.
- **Finding the Calendly user (I3, Research §5).** `GET /calendly-users?email=` returns each match's Calendly user URI and display name for the Administrator to confirm. The email is request input only: it is not stored, not logged, and not in the Change Log. Nothing but the OLAP Clinician ID and the Calendly user URI is stored for identity (Spec I1).
- **Personal identifiers.** None of the categories excluded by the Initiative's constraints is handled: no field in any table, request or log holds one.

## 9. REST API

Base path `/api/v1`. JSON, camelCase, enums and weekdays as strings, times `HH:mm`, dates `YYYY-MM-DD`, errors as RFC 7807 `application/problem+json` through `GlobalExceptionMiddleware` and `ProblemResponse` (reused from AM). No authentication yet (AD5): the caller comes from placeholder headers ([§8](#8-clinician-identity)), so there is no `401` in this wave. The routes name the Clinician (`{clinicianId}`) so an attempt on another Clinician's hours is a visible, refusable thing (Spec I6) rather than silently ignored.

### 9.1 Shared shapes

```jsonc
// HoursResponse — body of every successful hours call, and the header ETag: "<version>"
{
  "clinicianId": "c-102",
  "timezone": "Europe/London",                    // as Calendly holds it; display only (AD2)
  "version": "3f9a…",                              // opaque; send back as If-Match to change something
  "today": "2026-12-29",                           // the server's local date (AD2)
  "editableUntil": "2027-12-29",                   // today + 12 months (Spec §4)
  "weeklyHours": [                                 // always seven, Monday to Sunday
    { "day": "monday", "ranges": [ { "start": "09:00", "end": "11:30" }, { "start": "13:00", "end": "14:00" } ] },
    { "day": "saturday", "ranges": [] }            // empty = Unavailable
  ],
  "dateSpecificHours": [                           // today onwards only, sorted by date
    { "date": "2027-03-02", "ranges": [ { "start": "10:00", "end": "14:00" } ] },
    { "date": "2027-03-09", "ranges": [] }         // empty = that date is Unavailable
  ]
}

// ChangeLogEntryDto
{ "id": 981, "clinicianId": "c-102", "actorId": "c-102", "occurredOn": "2026-12-29T09:30:00Z",
  "kind": "DateHoursAdded", "targetDate": "2027-03-02",
  "before": { /* hours as read, or null */ }, "requested": { /* as received */ }, "after": { /* or null */ },
  "outcome": "Saved|Refused|RejectedByCalendly|Failed|Unconfirmed", "reason": null }
```

A range's `end` may be `23:59` and its `start` `00:00` (AD1). `dateSpecificHours` lists no past dates (Spec §4).

Every change request carries `If-Match: "<version>"` (the `version` of the hours the Clinician last saw); without it the API answers `428`.

### 9.2 Hours endpoints (Clinician, own hours only)

| # | Method and path | Purpose | Request | Success | Spec |
|---|---|---|---|---|---|
| 1 | `GET /clinicians/{clinicianId}/hours` | Current hours, read live from Calendly | — | `200` `HoursResponse` + `ETag` | R1, R3, R4, T1 |
| 2 | `PUT /clinicians/{clinicianId}/hours/weekly` | Replace the whole week | `{ "weeklyHours": [ {day, ranges} ×7 ] }` | `200` `HoursResponse` (read back, R2) | W1–W5 |
| 3 | `POST /clinicians/{clinicianId}/hours/dates` | Add Date-specific Hours | `{ "date": "2027-03-02", "ranges": [ … ] }` (`[]` = Unavailable) | `201` + `Location: …/hours/dates/2027-03-02`, `HoursResponse` | D2, D5, D6 |
| 4 | `PUT /clinicians/{clinicianId}/hours/dates/{date}` | Edit | `{ "ranges": [ … ] }` | `200` `HoursResponse` | D3, D5 |
| 5 | `DELETE /clinicians/{clinicianId}/hours/dates/{date}` | Remove | — | `200` `HoursResponse` | D4 |
| 6 | *Endpoint 6 was the timezone change and is deferred (AD2); the number is kept so references stay stable.* It would be `PUT /clinicians/{clinicianId}/hours/timezone`, one more Change Attempt. | | | | T2, T4, T5 |

Endpoints 2–5 each are exactly one Change Attempt, one Calendly write and one Change Log entry (Spec D6). The `200` of a delete returns the new hours, not `204`, because the Clinician must see what Calendly holds (R2).

### 9.3 Change Log and link endpoints

| # | Method and path | Who | Purpose | Success |
|---|---|---|---|---|
| 7 | `GET /clinicians/{clinicianId}/change-log?cursor=&pageSize=` | the Clinician (own), or an Administrator | Entries newest first; `pageSize` default 50, max 200 | `200` `{ items: [ChangeLogEntryDto], nextCursor }` |
| 8 | `GET /change-log?clinicianId=&from=&to=&outcome=&cursor=&pageSize=` | Administrator | All entries; `from` and `to` are ISO 8601 UTC instants, `outcome` is one of `Saved`, `Refused`, `RejectedByCalendly`, `Failed`, `Unconfirmed` | `200` as above |
| 9 | `PUT`, `PATCH`, `DELETE /change-log/{entryId}` | anyone | There to refuse (L1) | always `405`, `Allow: GET`, detail "Change Log entries cannot be changed or deleted." |
| 10 | `GET /calendly-users?email=` | Administrator | Find the Calendly user to link (Spec open question 7) | `200` `[ { "calendlyUserUri", "displayName", "linkedClinicianId" } ]` |
| 11 | `GET /clinicians/{clinicianId}/calendly-link` | Administrator | Read a link | `200` `{ clinicianId, calendlyUserUri, createdBy, createdOn }`, or `404` |
| 12 | `PUT /clinicians/{clinicianId}/calendly-link` | Administrator | Create or change. Body: exactly one of `{ "calendlyUserUri": "<uri>" }` (stored as given) or `{ "email": "<address>" }` (looked up once through E4; exactly one match is linked; the email is not stored or logged). | `200` `{ clinicianId, calendlyUserUri, createdBy, createdOn }`. `400 validation` if both or neither field is sent; `404 calendly-user-not-found` for an email with no match; `409 calendly-user-already-linked` (I2) |
| 13 | `DELETE /clinicians/{clinicianId}/calendly-link` | Administrator | Remove | `204` |

### 9.4 Problem details

Shape (reused from AM's `ProblemResponse`): `{ type, title, status, detail, instance }` plus extensions. Added here: `type` is `urn:scheduling-service:problem:<slug>` so a client can branch on it without parsing text; `errors` is a list of `{ field, message }` (AM's `errors` is a list of strings; here the field is needed to name a day or date, Spec §4); `outcome` is the Change Log outcome of the attempt; `current` is the `HoursResponse` Calendly holds when known, so the screen can show it without another call. The `detail` strings below are the specification's.

| Refusal | Status | `type` slug | `detail` (what the Clinician sees) | Change Log outcome | `current` |
|---|---|---|---|---|---|
| Overlap, end not after start, crossing midnight, step, unreadable time or date, duplicate day or date (Spec §4) | 400 | `validation` | the rule's message ([§3.2](#32-hoursrules-validation-in-one-place)); `errors[]` names the day or date | Refused | no |
| Date beyond 12 months, or in the past (Spec §4, D8) | 400 | `validation` | "Dates can be set up to 12 months ahead (until 2027-12-29)." / "Past dates cannot be changed." | Refused | no (nothing was read; the UI keeps what is on screen) |
| Another Clinician's hours, link or log (Spec I6, L2, I3) | 403 | `forbidden` | "You can only view and change your own hours." (for the other, the Spec's own words) | Refused (a change endpoint; the row is filed under the caller, [§4.1](#41-use-cases)) | no |
| Edit or remove a date with no override (D3, D4) | 404 | `no-date-hours` | "No date-specific hours for that date." | Refused | yes |
| Clinician not linked (I4, §7 row 4) | 409 | `not-linked` | "Your OLAP account is not linked to Calendly. Contact an administrator." | Refused | no |
| Add on a date that has hours (D2) | 409 | `date-hours-exist` | "Hours already set for 2027-03-09. Edit them instead." | Refused | yes |
| Calendly user already linked (I2) | 409 | `calendly-user-already-linked` | "That Calendly user is linked to another clinician." | — | no |
| Administrator looks up a Calendly user that doesn't exist | 404 | `calendly-user-not-found` | "No Calendly user found." | — | no |
| Stale save (R5) | 412 | `stale-hours` | "Your hours were changed elsewhere. The current hours are shown; please make your change again." | Refused (provisional, [OQ4](#16-decisions-and-open-questions)) | yes |
| Missing `If-Match` | 428 | `precondition-required` | "Send the version of the hours you last saw." | — | no |
| Calendly rejects the change (§7 row 1) | 422 | `calendly-rejected` | "Calendly did not accept this change: <reason in plain words>. Nothing was saved." | RejectedByCalendly | yes |
| Calendly fails or is unreachable during a save (§7 row 2) | 502 (`Unreachable`, `NotAuthorised`, `UnexpectedResponse`, `UserNotFound`), 504 (`Timeout`), 503 + `Retry-After` (`RateLimited`) | `calendly-unavailable` | "The change could not be saved. Nothing was changed. Try again." | Failed | yes, if the read worked |
| Save sent, result not confirmed (§7 row 3) | 502 | `save-unconfirmed` | "We could not confirm whether this was saved. Reload to see your current hours." | Unconfirmed | yes, if readable |
| Calendly can't be read (R3, I5) | 502 / 504 / 503 as above | `calendly-unavailable` | "Your hours can't be loaded from Calendly right now. Try again." | — (a view isn't logged) | no |
| Change Log entry edited or deleted (L1) | 405 | `change-log-immutable` | "Change Log entries cannot be changed or deleted." | — | no |
| Unreadable body (not JSON) | 400 | `validation` | names the problem | not logged in the Change Log ([G8](#15-gaps-and-provisional-choices)) | no |
| Anything unexpected | 500 | `server-error` | "An unexpected error occurred." | — | no |

`ChangeNotSavedException` carries the `type`, status and `current`; the middleware writes them. The `calendly-unavailable` status is the adapter's `FailureKind`, so a change in Calendly's behaviour changes one mapping.

### 9.5 OpenAPI and CORS

`AddOpenApi` stays (the scaffold has it); the document is the contract the UI types are written against. CORS is `Cors:AllowedOrigins` (empty allows none), as AM. Storybook's dev server proxies the API so it needs no CORS entry ([§10.4](#104-how-the-screens-call-the-real-service)).

## 10. The UI package

### 10.1 Where and what

`ui/` in this repository, package `@cogstate-dev/scheduling-service-ui`, modelled on `artifact-management/ui`.

**Reused from `artifact-management/ui`** (copied as configuration, not as shared code): `package.json` shape and scripts (`format`, `lint`, `typecheck`, `build:package`, `build:showcase`, `build`, `test`, `storybook`), `tsconfig.json` and `tsconfig.build.json`, `rollup.config.mjs`, `.storybook/main.ts` (with the Vite dev proxy), `.storybook/preview.tsx`, `eslint.config.mjs`, `.prettierrc.json`, `.prettierignore`, `jest.config.cjs`, `jest.environment.cjs`, `jest.setup.ts`, `src/test/*` mocks, `.npmrc` (`@cogstate-dev` registry and `${NPM_TOKEN}`), `.gitignore`, the README layout, the `api/client.ts` pattern (`createXApiClient({ apiBaseUrl, getRequestHeaders })`, `ProblemDetails`, `toProblem`), `stories/callers.ts` (placeholder caller headers), `stories/fixtureClient.ts`, and `src/local/` for MUI pieces missing from the shared library.
**Stack**: React 18, TypeScript, MUI 5, Emotion, `@cogstate-dev/common-components-ui` (peer dependency, same pinned version as AM), Storybook 8.6, Jest and Testing Library, Rollup, Node 22. The shared library is never copied.

### 10.2 Public surface

```tsx
<AvailabilityScreen
  apiBaseUrl="https://…/api/v1"
  clinicianId="c-102"                       // from the host's own identity
  getRequestHeaders={() => ({ Authorization: `Bearer …` })}
  onError={(problem) => …}
/>
```

Also exported: `WeeklyHoursEditor`, `DateSpecificHoursList`, `DateDialog`, `TimezoneNote`, `ChangeLogTable`, `CalendlyLinksAdmin`, and `createSchedulingApiClient`, so a production host can assemble its own screen. The component reads no identity itself (the host supplies the headers) and has no router or global state, as AM's `ArtifactManager`.

### 10.3 Component breakdown

The design is the user's UI snapshot as built in Task 004's prototype (`artifacts/availability-prototype/`, Storybook on fixture data, approved). The production components **take the prototype's names and states**; what the prototype didn't need, or what only a live service needs, is marked *added*. The prototype uses plain MUI 5 in the snapshot's dark style because the shared library needs a registry token; the production package builds on `@cogstate-dev/common-components-ui` where it has the block and on `src/local/` MUI pieces where it doesn't (the AM convention).

| Component | What it shows or does | Prototype counterpart | Library blocks | Spec |
|---|---|---|---|---|
| `AvailabilityScreen` | The whole screen and the host-facing component. Loads `GET …/hours`, owns the draft, the saved state and the notice, hands data to the panels, reports problems to `onError`. States: viewing, **Saving…** (controls disabled, spinner), success and error banner. | `AvailabilityScreen` (its fixture props `save`, `initialWeek`, … are replaced by the API client) | `Card`, `Spinner` | R1 |
| `WeeklyHoursEditor` | "Weekly hours" panel with **Save** and **Cancel** under it (the whole week is saved at once, W4). Save shows a spinner and "Saving…" and disables every control while the request runs; Cancel returns to what Calendly holds. | The weekly panel inside `AvailabilityScreen` (extracted) | `Button` | W1–W5 |
| `WeekdayRow` | Weekday `Avatar`, its `RangeRow`s or "Unavailable", add (+), the **copy icon, dimmed and with no behaviour** (out of scope per the Initiative), and the day's own validation message. Removing a day's last range makes it Unavailable (W3). | The weekday row inside `AvailabilityScreen` (extracted) | `Tooltip` | W2, W3 |
| `Avatar` | The weekday letter in a circle. | `Avatar` | | |
| `RangeRow` | Start and end `TimeSelect`s and a remove (×). | `RangeRow` | | W1 |
| `TimeSelect` | Times in 15-minute steps from `00:00`; **`11:59pm` as the one off-step time, as the end of a day** (AD1). | `TimeSelect` (stories `StepRefusal`, `EndOfDay`) | `Dropdown` | W1 |
| `DateSpecificHoursList` | "Date-specific hours" panel: entries from today on, grouped by year, each with its ranges or "Unavailable", edit and remove, and the **+ Hours** button. Never lists a past date; empty state when there are none. | The date panel inside `AvailabilityScreen` (extracted; stories `PastDate`, `NoDateHours`) | list | D1–D5, §4 |
| `DateDialog` | Add or edit one date, with its ranges and an "Unavailable" switch. Refuses a past date, a date beyond 12 months, and a date that already has hours, each with the specification's message. | `DateDialog` (story `AddDateHours`). The date limits come from `today` and `editableUntil` in the response, never computed in the UI. | `ModalBox`, `InputField` | D2, D3, D5 |
| `TimezoneNote` | The line "Times are in your timezone: *<timezone Calendly holds>*", read-only (T1). Changing the timezone is deferred (AD2). | The "Times are in your timezone" line | | T1 |
| `Banner` | One notice for success and for every error: the API's `detail`, and `errors[]` beside the day or date they name; the entered values are kept. Kinds: success, error. | `Banner` (success and error banners; stories `CalendlyRejects`, `CalendlyFails`, `ValidationErrors`) | `Notice` (local) | §4, §7 |
| `StaleHoursNotice` | *Added.* On `stale-hours`: shows `current` and asks to make the change again. A `Banner` kind plus the refreshed hours. | none | | R5 |
| `LoadErrorNotice` | *Added.* The R3 message and a retry; the editors are disabled while it shows. | none | | R3, I5 |
| `NotLinkedNotice` | *Added.* The I4 message; no editors. | none | | I4 |
| `ChangeLogTable` | *Added.* The Clinician's own entries (outcome, kind, times, before and after). Administrator variant takes a Clinician filter. | none | `DataTable` | L2 |
| `CalendlyLinksAdmin` | *Added.* Administrator: look up by email, link, relink, remove. | none | `InputField`, `Button` | I3 |

The prototype's stories become the fixture stories (`Viewing`, `SaveInProgress`, `CalendlyRejects`, `CalendlyFails`, `ValidationErrors`, `StepRefusal`, `EndOfDay`, `AddDateHours`, `PastDate`, `NoDateHours`), with the *added* states (stale, load error, not linked, unconfirmed, rate limited) added in the prototype's style and **pointed out to the user** in the Task that builds them. The prototype's fake save (`save` argument: saved, rejected, failed, delay) is replaced by `fixtureClient.ts`.

Rules of the UI, as in AM: it renders what the API returned; the server is the authority, so client checks (the 15-minute `TimeSelect`, the date range) only make refusals rare, never replace them; it shows an action only when the API serves the screen that uses it; no copy-to-days, daily or monthly view exists, even disabled (except the inert copy icon the snapshot shows).

### 10.4 How the screens call the real service

- The package imports nothing from the service. Its types in `src/api/types.ts` are written from the OpenAPI document and the shapes of [§9.1](#91-shared-shapes). `createSchedulingApiClient` is the only module that does HTTP.
- `.storybook/main.ts` proxies `/api` (development server only) to the local API (`SCHEDULING_API_URL`, default `http://localhost:5043`), so the browser calls its own origin and the API needs no CORS entry, exactly as AM. The static `storybook-static` build has no proxy, so its Live story needs a same-origin API.
- **Live stories** (`stories/Live.stories.tsx`, as AM's `LiveApi`): a stand-in host that sends the placeholder caller headers of the chosen caller (`stories/callers.ts`; no token issuer, AD5) and renders `AvailabilityScreen` against the real service, which reads and writes the real Calendly account. Callers: a linked Clinician, an unlinked Clinician, a second Clinician (to try Spec I6), an Administrator. The Calendly token is not in the browser; it is in the API's environment.
- **Fixture stories** (`stories/States.stories.tsx`, `fixtureClient.ts`): the same components against a fake client, for what a live account can't be asked to do on demand: Calendly refusal, unreachable, stale, unconfirmed, rate limited, the R3 error, a date at the 12-month limit. They are also the Jest component tests' data.
- Replacing the screens in production means rendering the exported components, or writing new ones, against the same endpoints; no service change, because nothing in the service refers to the UI (a Task acceptance check in [§14](#14-proposed-vertical-slicing), S1).

## 11. Running locally and validation

### 11.1 Running the service with Storybook

1. **Database.** A SQL Server the developer owns (LocalDB is enough). Set `ConnectionStrings__SchedulingDb` in the terminal or as a user secret of the API project, and run the migrations (`dotnet ef database update …`, documented in the README).
2. **Terminal 1, the API**: set the Calendly token as in [§6.4](#64-supplying-the-credential-locally), then `dotnet run --project SchedulingService/SchedulingService.Api --launch-profile http`. It listens on `http://localhost:5043` (the scaffold's `launchSettings.json` profile).
3. **Terminal 2, Storybook**: `$env:NPM_TOKEN = Read-Host …` (a GitHub token with `read:packages`; the same prompt technique), `cd ui; npm ci; npm run storybook` (port 6006, proxying to the API).
4. Open the **Live** stories and pick a caller.

The README gains this section in Slice 1, and the `ui/README.md` the live-showcase detail, as AM does.

### 11.2 `validate.ps1`

`validate.ps1` today covers the .NET solution only. It is extended **as AM's `validate.ps1` is** (the reused pattern: `Invoke-Npm`, a `ui/node_modules` check, `Invoke-Step`, and `validate.tests.ps1` as its self-check):

| Command | .NET (existing) | Added for `ui/` |
|---|---|---|
| `lint` | `dotnet format --verify-no-changes` | `npm run lint` (ESLint with zero warnings, Prettier check) |
| `build` | `dotnet build -warnaserror` | `npm run build` (typecheck, Rollup package, static Storybook) |
| `test` | `dotnet test --filter 'Category!=Integration & Category!=Live'` | `npm test` (Jest once) |
| `format` | `dotnet format` | `npm run format` |

If `ui/node_modules` is missing, the UI steps fail with the message to run `npm ci` with `NPM_TOKEN` set (the AM message). A machine without Docker or a Calendly token passes, because Integration and Live tests are excluded by the existing filter.

**CI/CD is out of scope for now (AD4).** No workflow is added or changed. `.github/workflows/backend-workflows.yaml` stays the proxy to the organisation's router, which this repository does not show covering `ui/`. When CI is taken up, the `ui/` scripts above (`lint`, `build`, `test`) are what it should run, with `NPM_TOKEN` supplied as a secret.

### 11.3 First run and Development linking

A Clinician needs a Calendly Link before slice 1 can show anything, and the Administrator link screen arrives in S8. For S1 only, a Development-only seeder links one development Clinician to the **token owner**: with `Scheduling:Development:LinkClinicianToTokenOwner` set to a development Clinician ID, startup (Development only, refused elsewhere) calls `GET /users/me` (E3) and writes that user's URI into `CalendlyLink`. The URI comes from the token at runtime; it is never in a file. A second development Clinician has no link, which shows Spec I4.

## 12. Test strategy

| Project | Contents | Needs |
|---|---|---|
| `Domain.UnitTests` | `HoursRules` and every `AvailabilityChange` against the specification's worked examples (W, D, §4, T, I series), including each refusal text; `ClockTime` (including `23:59` and `00:00`); "today" from a fake `TimeProvider` with a non-UTC local zone. | — |
| `Application.UnitTests` | Services with fakes of every port and a fake `TimeProvider`: the `ChangeAttempt` sequence and the Change Log entry for every outcome ([§7.2](#72-change-log) table), D6 (two attempts, two entries, first stays saved), I6, L2, I2. | — |
| `Infrastructure.UnitTests` | The adapter through a fake `HttpMessageHandler` serving **the response bodies recorded in the research** (200 schedule, 400 invalid, 404, 401, 403 scope, 500, a lost answer, 429): mapping both ways, the raw-rule passthrough, `HoursVersionCalculator`, the save sequence and its read-back branches, retries and timeouts, the translator table; credential provider selection; the architecture and no-secret-in-config tests of [§6](#6-calendly-authentication). | — |
| `Api.UnitTests` | Controllers and middleware through `WebApplicationFactory` with fake ports: every status and problem of [§9.4](#94-problem-details), `If-Match`, ownership, `405` on the log. The host is built with a dummy `Calendly:AccessToken` (so the startup check passes) and a fake `IAvailabilityGateway`. | — |
| `Infrastructure.IntegrationTests` | `[Trait("Category","Integration")]`: EF mappings, the unique indexes of the link, the append-only trigger (an update and a delete fail), paging. | SQL Server (Testcontainers) |
| `Infrastructure.IntegrationTests` (live) | `[Trait("Category","Live")]`: read-only calls against Calendly with `Calendly__AccessToken` in the environment; skip themselves when it is absent. Writes only against a test schedule the developer names, never in CI. | the token |
| `ui/` | Jest and Testing Library per component and for the client; Storybook stories for each state. | — |

The specification's worked examples are the test list: each example becomes a Domain or Application test with the same wording, except where AD1, AD2, AD3 or AD5 amend them (then the test follows this document until the specification is updated).

## 13. Specification rule → module

| Rule | Owner | Where else it shows |
|---|---|---|
| §1 P1 Calendly is the authority; no copy | No hours table; `IAvailabilityGateway` reads live every time | `AvailabilityScreen` loads on every view |
| §1 P2 saved or not kept | [§7.3](#73-why-a-failed-save-leaves-nothing-in-olap); `ChangeAttempt` runner | Problem types `calendly-*` |
| §1 P3 own hours only | `ClinicianAccessPolicy.EnsureOwn` | `403 forbidden` |
| §1 P4 every attempt logged | `ChangeAttempt` runner (steps 1 and 6). Including a refused change to another Clinician's hours (I6), filed under the caller | `ChangeLogTable` |
| W1 range, 15-minute step, `23:59` as the last end (AD1) | `ClockTime`, `TimeRange`, `HoursRules` (step, order) | `TimeSelect`, `RangeRow` |
| W2 several ranges, no overlap | `DayHours`, `HoursRules` (overlap) | `WeekdayRow` add (+) |
| W3 Unavailable weekday = no ranges | `DayHours` empty; `wday` rule with `intervals: []` (Research §3.2) | `WeekdayRow` "Unavailable" |
| W4 whole week at once | `AvailabilityChange.ReplaceWeeklyHours`, one `PATCH` (Research §4.2) | `WeeklyHoursEditor` Save |
| W5 weekly applies when no override | Calendly's own rule resolution (rule list); OLAP shows both lists | — |
| D1 one per date | `ClinicianHours.DateSpecific` unique by date; `ScheduleMapper` writes one rule per date | `DateSpecificHoursList` |
| D2 add refuses existing | `AddDateHours.ApplyTo` → `StateRefusal(DateHoursExist)` → `RefusedByState` → `409 date-hours-exist` with `current` | `DateDialog` (add) |
| D3 edit | `EditDateHours`; `StateRefusal(NoDateHours)` → `RefusedByState` → `404 no-date-hours` with `current` if none | `DateDialog` (edit) |
| D4 remove | `RemoveDateHours`; `StateRefusal(NoDateHours)` → `RefusedByState` → `404 no-date-hours` with `current` if none | list row remove |
| D5 single date Unavailable | `DateSpecificHours` with empty `DayHours`; `date` rule `intervals: []` (Research §3.2 [V]) | "Unavailable" switch |
| D6 each its own attempt | one endpoint, one `PATCH`, one entry per change | — |
| D7 weekly never touches dates | `ReplaceWeeklyHours` leaves `DateSpecific`; raw `date` rules pass through ([§5.3](#53-mapping-to-and-from-calendly-rules)) | — |
| D8 date limits | `HoursRules` (future, past) | `DateDialog` range from `today`, `editableUntil` |
| §4 overlap, end, midnight, step, empty, future, past, invalid input | `HoursRules`; Application validators for unreadable input | `Banner` |
| T1 wall-clock hours, timezone shown | Calendly stores local `HH:mm` + `timezone` (Research §3.2); no conversion in OLAP; the timezone text is displayed. T2, T4, T5 **deferred** (AD2) | `TimezoneNote` (display only) |
| T3 daylight saving | Deferred (AD2); Calendly interprets the hours, no OLAP code | — |
| T2 IANA name, unknown refused; T4 change keeps wall-clock hours; T5 rejected change leaves old zone | **Deferred (AD2).** No module yet; it would be a `ChangeTimezone` kind of `AvailabilityChange` and endpoint 6 | — |
| R1 always shown from Calendly | `HoursService.GetAsync` | `AvailabilityScreen` |
| R2 read back after save | `ModifyAsync` step 7; `after` = what Calendly holds | `AvailabilityScreen` uses the response |
| R3 unreachable: error, no hours, editing disabled | `CalendlyUnavailableException` → `calendly-unavailable` | `LoadErrorNotice` |
| R4 changed in Calendly shows next view | No cache | — |
| R5 stale save refused | `HoursVersion`, [§5.5](#55-detecting-changes-made-elsewhere-and-the-stale-save-check); `412 stale-hours` | `StaleHoursNotice` |
| §7 row 1 Calendly refuses | `CalendlyErrorTranslator` 4xx → `422 calendly-rejected` | `Banner` |
| §7 row 2 unreachable, times out, errors | Translator; a 5xx or a lost answer is read back first (§5.4 step 8) and ends Saved, Failed or Unconfirmed | `Banner` |
| §7 row 3 unconfirmed | `ModifyAsync` steps 7 and 8 → `save-unconfirmed` | `Banner` (Reload) |
| §7 row 4 not linked | `not-linked` | `NotLinkedNotice` |
| §7 multi-part all-or-nothing | One `PATCH` per attempt (Research §4.2 [V]) | — |
| §8 entry content | `ChangeLogEntry` and the table of [§7.2](#72-change-log) | `ChangeLogTable` |
| L1 append-only | Port has no update/delete; DB trigger and grants | `405 change-log-immutable` |
| L2 own or Administrator reads | `ChangeLogService`; endpoints 7, 8 | `ChangeLogTable` |
| L3 7 years | Nothing deletes; index for a later job ([G13](#15-gaps-and-provisional-choices)) | — |
| L4 log isn't the authority | No code reads the log to build hours | — |
| L5 direct Calendly changes unlogged | Nothing detects them | — |
| I1 identified by Clinician ID + Calendly user | `CalendlyLink` | — |
| I2 one-to-one | Unique key and unique index; `CalendlyLinkService` message | `CalendlyLinksAdmin` |
| I3 only Administrators manage links | `ClinicianAccessPolicy.EnsureAdministrator`; endpoints 10–13 | `CalendlyLinksAdmin` |
| I4 unlinked sees message | `not-linked` | `NotLinkedNotice` |
| I5 deleted Calendly user | `CalendlyUnavailableException(UserNotFound)` | `LoadErrorNotice` |
| I6 only own link | `{clinicianId}` check before everything | — |

## 14. Proposed vertical slicing

There is no S6: it was the timezone change, deferred under AD2. The numbers are kept so that references to S7 to S9 stay stable.

Every slice is end-to-end through the API and a Storybook screen against the real service, with its own reviewable increment, in the order below. Slice dependencies are in the last column. Each slice is a vertical slice except the one marked **not vertical**.

| # | Slice | Increment a reviewer can see | Delivers (rules, modules) | Needs |
|---|---|---|---|---|
| **S1** | **Show a Clinician their current weekly hours from Calendly** (walking skeleton) | Run the API with the token set as in [§6.4](#64-supplying-the-credential-locally), open the Storybook **Live** story as the linked Clinician: the weekly hours match the Calendly account, the timezone is next to them, a second caller sees the not-linked notice and an unreachable Calendly shows the load error. Read-only. | Solution wiring (`Program.cs` cleaned, `AddApplication`/`AddInfrastructure`, `GlobalExceptionMiddleware`, `ProblemResponse`); Domain `ClockTime`, `TimeRange`, `DayHours`, `WeeklyHours`, `ClinicianHours`, `CalendlyLink`; Application `HoursService.GetAsync`, ports, `ClinicianAccessPolicy`; Infrastructure `CalendlyClient`, `CalendlyAuthHandler`, `ICalendlyCredentialProvider` + `ConfiguredTokenProvider`, `ScheduleMapper` (read), `HoursVersionCalculator`, `SchedulingDbContext` + `CalendlyLink` migration, Development linking ([§11.3](#113-first-run-and-development-linking)), `Calendly:AccessToken` options and the guards of [§6.1](#61-the-abstraction); Api `GET …/hours` (weekly and timezone; `dateSpecificHours` is `[]` until S4), the placeholder `HeaderCallerContext` (AD5); **`ui/` package**: scaffold, `createSchedulingApiClient`, `AvailabilityScreen`, `WeeklyHoursEditor` (read-only), `WeekdayRow`, `RangeRow`, `LoadErrorNotice`, `NotLinkedNotice`, Live and fixture stories; `validate.ps1` extended for `ui/` (no CI, AD4), README run instructions. Spec R1, R3, R4, I4–I6, T1, W3 (display). | — |
| **S2** | **Save weekly hours** | In the Live story the Clinician edits ranges, marks a day Unavailable and saves; the screen shows what Calendly holds; overlapping or off-step input is refused with the message naming the day; the Calendly site shows the change; the Change Log has a *Saved* and a *Refused* row (visible in SQL; the log screen is S7). | `HoursRules` (overlap, order, step, midnight), `ReplaceWeeklyHours`, `ChangeAttempt` runner, `ChangeLogEntry` (Attempted and final rows) + migration with trigger + `ChangeLogStore`, `ScheduleMapper` write with raw passthrough, the read-modify-write in the gateway, `PUT …/hours/weekly`, `If-Match`, `Banner`, editable `WeeklyHoursEditor`. Spec W1–W5, §4 (weekly), D7, R2, L1, §8, I6 for writes. | S1 |
| **S3** | **Calendly refuses or fails a save; stale save** | Using fixture stories (and the Live story by revoking scope or changing hours in Calendly in another tab): rejected, failed, unconfirmed and stale saves each show their message, the screen shows Calendly's hours, and the log row has the right outcome; a retry later works. | Translator rows for every outcome, the no-answer read-back branches, retries and timeouts, `HoursVersion` stale check and `412`, per-user lock, `Retry-After` on `503`, the Change Log write-ahead failure handling (no write if the *Attempted* append fails), `StaleHoursNotice`. Spec §7, R5. | S2 |
| **S4** | **See and add Date-specific Hours** | The list from today on (past dates absent), **+ Hours** adds a date with ranges or as Unavailable; it replaces the weekly hours on that date in Calendly; adding to an existing date, a past date or one beyond 12 months is refused. | `DateSpecificHours`, `AddDateHours`, window rules, read mapping of date rules, `POST …/hours/dates`, `DateSpecificHoursList`, `DateDialog`. Spec D1, D2, D5, D6, D8, §4 future and past, W5. | S2 |
| **S5** | **Edit and remove Date-specific Hours** | Edit a date's ranges or Unavailable status, remove it (the date follows the weekly hours again); weekly changes leave dates untouched (D7 shown). | `EditDateHours`, `RemoveDateHours`, `PUT` and `DELETE …/hours/dates/{date}`, row actions. Spec D3, D4, D7. | S4 |
| **S7** | **Read the Change Log** | A Clinician's **Change log** screen lists their own attempts with outcome and before/after; an Administrator reads any Clinician's; another Clinician's log is refused; editing or deleting an entry returns the L1 message. | `ChangeLogService`, endpoints 7–9, `ChangeLogTable`. Spec L1, L2, §8 (read side). | S2 (S4, S5 add more kinds) |
| **S8** | **Administrator manages Calendly Links** | An Administrator looks up a Calendly user by email, links a Clinician, relinks, removes; a user already linked is refused; the Development seeder becomes optional. | `CalendlyLinkService`, `ICalendlyUserDirectory` (E3, E4), endpoints 10–13, `CalendlyLinksAdmin`. Spec I1–I3, open question 7. | S1 |
| **S9** | **Re-verify with the service account** (**not vertical**: a verification Task that writes a results document and no production code) | A results document for the **13 remaining** items of the research checklist (1 to 9 and 12 to 15; items 10 and 11 are deferred under AD2) plus item 16 added in [§6.3](#63-what-the-service-account-check-can-change), each with the request made, the status and body seen, and what it means for the design (including whether the credential switch needs only a change of `Calendly:AccessToken`, [§6.3](#63-what-the-service-account-check-can-change)). The probe scripts are throwaway, as in the research, and are not committed. | **No production code and no test code.** Every fix the results call for (a translator row, an option value, a per-Clinician provider, a specification change) becomes its own Task, planned after the results. Required before a production release; a failure of checklist item 1 or 2 may add a Task for per-Clinician consent ([OQ9](#16-decisions-and-open-questions)). | S3, S8 |

S1 is the largest slice because it also builds the `ui/` package and extends `validate.ps1` (local only, AD4). These can't be split into a vertical slice of their own (a package with no screen is not an end-to-end increment). If review capacity is the concern, the alternative is a **non-vertical** Task S0 (`ui/` scaffold, `validate.ps1`, an empty Storybook) before S1, which leaves S1 as the read-only vertical increment. S8 can proceed in parallel with S2 once S1 lands; S7 follows S2, and S4 follows S2 and S5 follows S4.

## 15. Gaps and provisional choices

| # | Item | Choice made here (provisional) |
|---|---|---|
| G1 | Persistence store for the link and the Change Log | SQL Server with EF Core, as AM ([DR-1](#dr-1-sql-server-and-ef-core)). |
| G2 | Identity | Placeholder caller headers, Development only (AD5, [§8](#8-clinician-identity)). |
| G3 | URL and status choices not in the specification | Routes with `{clinicianId}`; `412` for a stale save; `422` for a Calendly refusal; `428` without `If-Match`; `409` for not-linked and for an existing date. |
| G4 | Hours version | A content hash computed by the adapter, not Calendly's `ETag` ([§5.5](#55-detecting-changes-made-elsewhere-and-the-stale-save-check)). |
| G5 | Saving a day-of-week with duplicate or missing weekdays in the request | `400 validation` naming the weekday. |
| G6 | *(withdrawn)* | A refused change to another Clinician's hours is a Refused Change Attempt filed under the caller ([§4.1](#41-use-cases), [§7.2](#72-change-log)); it is no longer a gap. The number is kept so references stay stable. |
| G7 | Before values of refusals | Validation refusals made before any read (including the two date rules, which use the server's local date, AD2) record `Before = null`. State-rule refusals and stale saves, which happen after the read, record it. |
| G8 | A request body that isn't JSON | `400`, operational log only; there are no values to record as a Change Attempt. |
| G9 | Calendly data the Domain can't hold | Zero-length ranges are dropped on read; two rules for one date are merged on read; a user with no default schedule or several is served the default one or fails with `UnexpectedResponse`; Each is logged as a warning. The first two can only arise from direct use of Calendly's API, which accepts them (Research §3.3 [V] P2 C3, P3 H5); whether Calendly's own site can create them was not checked. |
| G10 | Past date rules on a write | Left out of every `rules` write ([§5.3](#53-mapping-to-and-from-calendly-rules)): re-sending one before yesterday is refused (Research §3.3 (P2 C8)), they're not shown, and Calendly's own treatment of them is unknown (checklist 9). |
| G11 | Window between the stale check and the write | Not closeable while Calendly ignores `If-Match` (Research §6). A change in Calendly in that moment is overwritten. |
| G12 | Plain-words reasons for Calendly 400s | A small map from Calendly `parameter` patterns to words, falling back to Calendly's `message`. Calendly 400s should not occur after OLAP's own validation. |
| G13 | Retention and who may delete | Nothing is deleted; no retention job; the application database user can't update or delete. |
| G14 | Rate limit | One shared bucket for all Clinicians if one token serves them; no client-side throttle; see [§5.8](#58-retries-timeouts-and-rate-limits). |
| G15 | "Today" uses the server's timezone | Past-date and 12-month checks use the date on the host's clock in its system timezone (AD2), which can differ from the schedule timezone Calendly holds, so a date near midnight may be judged a day early or late for a Clinician in another zone. Accepted until timezone handling is built. |

## 16. Decisions and open questions

### 16.1 Decided by the user

**The specification will differ until a documentation Task updates it.** AD1, AD2, AD3 and AD5 change what `specification.md` says (W1 and the midnight rule, the timezone rules T1–T5 and "today", the Change Log entry, and the signed-in caller). `specification.md` is Task 001's frozen output and is not edited here; the planning wave will add a documentation Task for it. Until that Task is done, where the two documents differ, this one governs these four points.

| # | Decision | Effect on this design |
|---|---|---|
| AD1 | **`24:00` is dropped (was OQ1).** Calendly refuses `24:00` and accepts `23:59` as an end and `00:00` as a start (Research §3.3 [V] P2 A5, P3 H1 to H3); **decided by the user**, who confirmed accepting those two forms. Times therefore run `00:00` to `23:59`. | `ClockTime` has no `24:00`; no mapping in the adapter; the 15-minute step exempts an end of `23:59`; the midnight message says `22:00-23:59`. Spec W1's "End may be `24:00`" and its midnight example are amended to `23:59`. |
| AD2 | **Timezone handling is deferred (was OQ3).** "Today" for the past-date and 12-month rules is the date on the server's clock in the **system timezone** where the code runs. Daylight saving (T3) is deferred. | No `ClinicianTimezone` rules, no timezone-change use case, endpoint, slice or screen (old S6). Calendly's schedule timezone is read and shown as text only. Spec T1 (shown), T2, T3, T4, T5 are deferred; [G15](#15-gaps-and-provisional-choices) records the known mismatch. |
| AD3 | **No save happens if logging fails (was OQ5).** **Decided by the user**: the requirement, and the mechanism of logging before the write (confirmed on 2026-12-29). | Write-ahead logging: an *Attempted* row is appended before the Calendly write, and the write is not sent if that append fails ([§7.2](#72-change-log)). |
| AD4 | **CI/CD is skipped for now (was OQ6).** | No workflow added or changed; `validate.ps1` still covers `ui/` locally ([§11.2](#112-validateps1)). |
| AD5 | **Authentication and authorization are not implemented yet (settles OQ8).** | Placeholder caller headers instead of JWT and a token issuer ([§8](#8-clinician-identity)). |

### 16.2 Deferred

Not decided now. The design builds the provisional behaviour named here and keeps it behind one module so a later answer is a small change.

| # | Question | Provisional behaviour until decided | Deferred to |
|---|---|---|---|
| OQ2 | The specification's two refusal examples `14:00-09:00` ("End must be later than start") and `22:00-02:00` ("A range cannot cross midnight") are the same input shape (end before start); a rule can't tell them apart. Options: (a) one combined message for any end before start; (b) a threshold guess (fragile); (c) the UI offers only ends after the start, the API uses (a). | (a), with (c) in the UI. Equal times keep "End must be later than start." | Later |
| OQ4 | Change Log outcome of a stale save (R5); the specification defines *Refused* as a validation refusal before anything is sent. Options: (a) *Refused* with reason "Hours changed elsewhere"; (b) a new outcome `Stale` (string column, plus glossary and Spec §7, §8 changes). | (a) | Later |
| OQ7 | Two service instances: the per-user lock and stale check cover one instance only. Options: (a) run one instance; (b) a database application lock (`sp_getapplock`) per Calendly user around `ModifyAsync`. | (a) | Next wave |
| OQ8 | Identity provider and real authorization (the claims the placeholder replaces: a Clinician ID and an Administrator role). | Placeholder headers ([§8](#8-clinician-identity)) | Whenever authentication is built |
| OQ9 | Per-Clinician OAuth consent. If checklist item 1 or 2 shows no credential of the service reaches other users' schedules, per-Clinician tokens are needed; obtaining them is a consent redirect and callback (an Api endpoint and a UI step), so it is the one auth outcome outside "changes nothing outside Infrastructure" ([§6.3](#63-what-the-service-account-check-can-change)). | None; treat as a risk until S9 reports | Next wave |

Not questions, worth one line of confirmation when the Tasks are planned: the `412`, `422` and `428` status choices (G3) and the order of slices in [§14](#14-proposed-vertical-slicing).

## 17. What is reused from artifact-management

| Reused | From | Where here |
|---|---|---|
| Layering, folder names, plain services without a mediator | AM architecture §1, §2 | [§1](#1-overview) |
| Domain exceptions and `GlobalExceptionMiddleware` mapping | `ArtifactManagementService.Domain/Exceptions`, `Api/Middleware` | [§3.3](#33-exceptions), [§9.4](#94-problem-details) |
| `ProblemResponse` (RFC 7807 writer) | `Api/Middleware/ProblemResponse.cs` | [§9.4](#94-problem-details) (adds `type`, `outcome`, `current`; `errors` as `{field,message}`) |
| FluentValidation request validators | `Application/Validators` | [§4.3](#43-validators) |
| Single-place access policy | `ArtifactAccessPolicy` | `ClinicianAccessPolicy` |
| `ICallerContext` and the header-based placeholder caller (a `HeaderCallerContext`, as AM began) | `Api/Identity` | [§8](#8-clinician-identity) |
| SQL Server with EF Core, migrations in Infrastructure, connection string from secrets or environment | AM architecture §3, DR-1, Tasks 022, 040 | [§7.1](#71-store-and-what-it-holds) |
| CORS from `Cors:AllowedOrigins` | AM `Program.cs` | [§9.5](#95-openapi-and-cors) |
| Test projects and categories (`Integration`, `Live`) | AM architecture §11 | [§12](#12-test-strategy) |
| `ui/` tooling, Storybook with a dev proxy, live and fixture stories `local/` components, `.npmrc`, README | `artifact-management/ui` | [§10](#10-the-ui-package) |
| `validate.ps1` with `Invoke-Npm`, `ui/node_modules` check and `validate.tests.ps1` | `artifact-management/validate.ps1` | [§11.2](#112-validateps1) |
| Architecture document shape, decision records, rule → module table | AM architecture | this document |

## Decision records

### DR-1: SQL Server and EF Core

- **Context:** the service must keep the Calendly Link and an append-only Change Log for 7 years. It keeps nothing else.
- **Options:** (a) SQL Server with EF Core, as AM; (b) an append-only file or a document store; (c) Calendly custom data.
- **Decision:** (a), provisional. It has the transactional insert, unique indexes (Spec I2), triggers and grants the append-only rule needs, and the team's tooling, and AM already shows the conventions.
- **Consequences:** a database dependency for local runs; integration tests need Docker or an Azure SQL database as AM's do.

### DR-2: Read-modify-write inside the adapter, with a content-hash version

- **Context:** a write replaces Calendly's whole rule list (Research §3.4) and `PATCH` ignores `If-Match` (Research §6).
- **Options:** (a) Application reads, then writes a Domain model back through the adapter; (b) the adapter owns the read, the version check, the application of the change and the write; (c) trust the `ETag` as the version.
- **Decision:** (b) with a content-hash version. The rules the Domain doesn't model (past rules, duplicate date rules) pass through byte for byte, the check and the write see the same read, and nothing depends on a header Calendly might change.
- **Consequences:** `AvailabilityChange.ApplyTo` runs inside the adapter's lock; the port is a method that takes a Domain change, not a pair of get and set.

### DR-3: An internal credential provider with an `onBehalfOf` parameter

- **Context:** the credential changes from a temporary PAT to a service account token or an OAuth app, and it is not yet known whether one credential can write every Clinician's schedule (Research §7, §9).
- **Options:** (a) read `Calendly:AccessToken` in the HTTP client; (b) a provider interface; (c) a provider interface that is also told whose schedule the request is for.
- **Decision:** (c). The cost of the parameter is nothing now, and it is what makes a per-Clinician token store a drop-in.
- **Consequences:** the PAT, service account and OAuth-app cases differ only in a provider and a configuration value, all Infrastructure; obtaining per-Clinician consent would not be ([OQ9](#16-decisions-and-open-questions)).

### DR-4: The Clinician in the route; one change per request

- **Context:** the specification's refusal for "asks for the hours of another Clinician by changing the Clinician ID in the request" (I6) and "each add, edit or remove is its own save" (D6).
- **Decision:** `{clinicianId}` in every hours route, refused unless it is the caller's, and one endpoint per kind of change, each of which is exactly one Change Attempt, one Calendly write and one Change Log entry.
- **Consequences:** no batch endpoint exists, so no partial-success shape needs inventing; the UI sends a date add and a weekly save separately.

### DR-5: A UI package that is a client of the contract only

- **Context:** the Initiative requires screens that can later be replaced without changing the service.
- **Decision:** `ui/` imports nothing from the service and the service serves nothing for it; the Storybook dev server proxies to the API. The caller is whatever headers the host sends; the Storybook stories send the placeholder headers (D7).
- **Consequences:** the OpenAPI document is the contract; a production UI uses the same endpoints; the live stories are real calls to Calendly and so need a token and a database, which the fixture stories do not.
