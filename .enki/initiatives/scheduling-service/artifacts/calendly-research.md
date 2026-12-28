# Calendly availability write path: research

Facts about what the Calendly API v2 can read and write for a Clinician's hours, gathered for Task 003 (architecture). Facts only: no solution design here.

Terms (Clinician, Weekly Hours, Date-specific Hours, Time Range, Unavailable, Clinician Timezone, Calendly Link) are defined in `.enki/docs/domain.md`. The behaviour being checked against is in `specification.md` (rule codes such as W1, D2, R5 refer to it).

## 1. How to read this document

Every finding is marked:

- **[V]** verified with the temporary PAT: a live probe against the temporary Calendly account.
- **[D]** from docs only: stated in the Calendly docs, not exercised.

Probe names used as citations (scripts were run by the user in their own terminal and are not kept in the repo; no account IDs, names, emails or the token appear in this document):

| Probe | What it did |
|---|---|
| P1 | Read-only: `GET` users, memberships, schedules, event types, event-type availability, deliberately wrong requests, rate-limit headers. |
| P2 | Writes to the token owner's own default schedule, with read-back after each and a restore at the end. Groups A (accepted shapes), B (time step and range count), C (refusals), D (valid plus invalid in one request), E (timezone), F (`If-Match`), G (other responses). |
| P3 | A second write run on the same schedule: group H (end of day, ordering, duplicates, today), with read-back after each write. The restore at the end succeeded and the schedule matched the backup. |

Doc pages cited are under `https://developer.calendly.com/`, read on 2026-12-28, in their `.md` form (for example `api-docs/calendly-api/availability/update-user-availability-schedule.md`).

**Temporary-account context.** The probes ran on a temporary account on an API rate tier reported as `free` (50 requests per minute). It has 3 members with the organisation roles owner, admin and user, and the PAT belongs to the admin. It has one availability schedule per user. Whether `free` in the `x-ratelimit-tier` header is the subscription plan or only the API rate tier is not known; the docs do not document that header. Section 9 lists what could not be tested here.

**Credential.** Where a configuration key is needed for the token, it is `Calendly:AccessToken`, so swapping in the service account changes only the value.

## 2. Answer in short

- Weekly Hours and Date-specific Hours can **both be read and written** through the user availability schedule: `GET /user_availability_schedules?user=<user uri>` and `GET /user_availability_schedules/{uuid}` read; `PATCH /user_availability_schedules/{uuid}` writes. [V] (P1, P2, P3). The docs list the write endpoints, with scope `availability:write`, in the 2026-11-17 release notes. [D]
- Both kinds of hours live in **one rules list** on the schedule. A write sends the whole list; Calendly replaces everything. Changing one date therefore means sending the weekly rules and every other date rule again. [V] (P2 A2, A3; docs [D])
- The write path exists, so no fallback options or scope change need a decision from the user.
- Whether the service's own credential can write **another user's** schedule is **not verified** (the temporary PAT's admin could read another member's schedule; writing was deliberately not tested). It is on the checklist in section 12.

## 3. Reading and writing hours

### 3.1 Endpoints

| Purpose | Endpoint | Scope | Status |
|---|---|---|---|
| List a user's schedules | `GET /user_availability_schedules?user=<user uri>` (`user` required) | `availability:read` | [V] P1. Returns `collection` only, no pagination object. |
| Get one schedule | `GET /user_availability_schedules/{uuid}` | `availability:read` | [V] P1. Returns `resource`. |
| Change a schedule | `PATCH /user_availability_schedules/{uuid}`; body members `name`, `timezone`, `rules`, `default`, all optional | `availability:write` | [V] P2, P3 for `timezone` and `rules`. Response 200 with `resource`. [D] for `name` and `default`. |
| Create a schedule | `POST /user_availability_schedules` (`name`, `timezone`, `rules` required) | `availability:write` | [D] only; deliberately not run, because there is no way to delete the schedule afterwards. |
| Delete a schedule | none documented | | [D] none listed. [V] `DELETE` on an unknown schedule UUID returned 403 `{"title":"Forbidden","message":"This endpoint is unavailable"}` (P2 G3); `PUT` returned 404 (P2 G4). |
| Event type availability (read) | `GET /event_type_availability_schedules?event_type=<uri>` | `availability:read` | [V] P1. Returns `availability_setting: "host"` and an `availability_rule` (keys `name`, `rules`, `timezone`, `uri`, `user`). Its timezone and rule count matched the user's default schedule. |
| Event type availability (write) | `PATCH /event_type_availability_schedules?event_type=<uri>`: either a named user schedule, or custom `timezone` and `rules` | `availability:write` | [D] only; not run. Updating rules overwrites all the event type's rules. A non-admin sending another user gets 403. Returns 400 if the event type's `availability_setting` is `all`. |

Source for [D] rows: `api-docs/calendly-api/availability/*.md` and `release-notes/2026/11/17.md` ("You can now create an availability schedule for a user and change an existing one"). `docs/authentication/scopes.md` lists `availability:write` as "Create and update availability schedules for users and event types".

### 3.2 Representation

[V] (P1, P2, P3) A schedule is `{uri, name, user, default, timezone, rules}`.

- `rules` is a list of rule objects. A **weekly** rule is `{type:"wday", wday:"monday".."sunday", intervals:[{from:"HH:MM", to:"HH:MM"}]}`. A **date** rule is `{type:"date", date:"YYYY-MM-DD", intervals:[...]}`.
- **Unavailable weekday:** a `wday` rule with `intervals: []`. Accepted on write, returned as sent. (P1 shows Sunday and others stored this way; P2 A6.)
- **Unavailable date:** a `date` rule with `intervals: []`. Accepted and returned as sent (P2 A3). This differs from having no rule for the date, where the weekly rule applies.
- Times are 24-hour `HH:MM` strings, local to the schedule's `timezone`. (Docs [D]; consistent with P1 and P2.)
- `timezone` is one IANA-style name. An unknown name returns 400 with a body that lists every accepted name, including old aliases such as `Asia/Calcutta` and `Asia/Kolkata` (P2 E1).
- A schedule exists per user; the temporary account's user had one schedule with `default: true` (P1). The docs say a change applies to every event type that uses the schedule. [D] P1 showed the event type reporting the same timezone and rule count as the default schedule; it was not re-read after a write.

### 3.3 Rules Calendly enforces on a write

All [V] from P2 and P3 unless marked [D]. "Refused" means an HTTP 4xx or 5xx with the schedule unchanged afterwards (checked by read-back).

| Input | Result |
|---|---|
| Resend identical rules | 200, ETag unchanged (P2 A1). |
| Exactly one `wday` rule for each of the seven days | Required. A missing weekday, or two rules for one weekday, returns 400 `must include exactly one wday rule for each day of the week` (P2 C7, P3 H7). |
| Date rule with several ranges | Accepted; up to **47 ranges in one day** tested (P2 B3). No upper limit found. |
| Ranges that touch (09:00-12:00 and 12:00-13:00) | Accepted and stored as sent, not merged (P2 A4). |
| Time not on a 15-minute step (10:07), 5-minute step (10:05-10:20) | **Accepted** (P2 B1, B2). Calendly applies no 15-minute step on this endpoint. |
| Zero-length range (12:00-12:00) | **Accepted** (P2 C3). |
| End before start (14:00-09:00); range crossing midnight (22:00-02:00) | 400, `from must be before to` (P2 C2, C4). |
| End `24:00` | 400, `is in invalid format` (P2 A5). |
| End `23:59`, start `00:00`, range `23:45-23:59` | Accepted (P3 H1 to H3). |
| `9:00` without a leading zero; `25:99` | 400, `is in invalid format` (P3 H8; P2 C5). |
| Overlapping ranges on one date (09:00-12:00 and 11:00-14:00) | **500 Internal Server Error**, with the schedule unchanged (P2 C1, D1). Not a 4xx. |
| Same date twice in one request | **Accepted; both rules kept**, as two separate rules for that date (P3 H5). |
| Intervals sent out of order | Returned in the order sent, not sorted (P3 H4). |
| Date rule dated today, or yesterday | Accepted (P3 H6; P2 C9). |
| Date rule 3 days in the past | 400 `date must be yesterday or in the future` (P2 C8). Docs [D]: before yesterday returns 400. |
| Date rule far ahead | Accepted at 365, 366, 400 and 800 days ahead (P2 C10). Calendly has no 12-month limit on this endpoint. |
| Unknown weekday name | 400 `must be one of: sunday ... saturday` (P2 C11). |
| Empty body `{}` | 200, nothing changed (P2 E3). |
| Rules not changed, timezone changed | Accepted; the **hours keep their wall-clock text** and are reinterpreted in the new zone (P2 E2). Matches spec T4. |

### 3.4 Both kinds of hours in one write

[V] A `PATCH` that sends `rules` replaces the **entire** rule set: after P2 A2 (send original rules plus one new date) and A3 (send original rules plus a different date) the first date was gone. The docs say the same ("When rules is sent, it replaces the schedule's entire rule set") and describe read, edit, send all rules back. [D] Consequences for the service's saves:

- Saving Weekly Hours also carries every existing date rule.
- Adding, editing or removing one date carries the weekly rules and the other date rules.
- Past date rules (older than yesterday) are refused if sent again. [D]. The account had no past date rules, so what Calendly returns for them was not seen. [open]

## 4. Failures, refusals and all-or-nothing

### 4.1 Responses seen

| Case | Status and body | Source |
|---|---|---|
| Success | 200, `{"resource": {schedule}}` | [V] P2, P3 |
| Invalid field | 400 `{"title":"Invalid Argument","message":"The supplied parameters are invalid.","details":[{"message":..., "parameter":..., "code":..., "context":{"value":...}}]}`. `parameter` names the field, for example `rules[7].intervals[0].to`; for logic errors it is `rules`, `intervals` or `date`. `code` is `"invalid"` or `null`. | [V] P2 A5, C2, C5, C7, C8, C11, E1; P1 step 6 |
| Missing required query parameter | 400, `details:[{"message":"is missing","parameter":"user"}]` | [V] P1 |
| Unknown schedule UUID | 404 `{"title":"Resource Not Found","message":"The server could not find the requested resource."}` | [V] P1, P2 G2 |
| Invalid token | 401 `{"title":"Unauthenticated","message":"The access token is invalid"}` | [V] P2 G1. Docs [D]: also "The access token expired" and "The access token was revoked". |
| Missing scope | 403 `{"title":"Insufficient scope","message":"This operation requires the scopes listed in the 'required_scopes' array.","required_scopes":["organizations:read"]}`. The first PAT lacked `organizations:read`; both membership calls in P1 step 2 returned this body. | [V] P1 step 2, run with the first PAT. The checklist (item 3) re-checks the bodies with the service account. |
| Overlapping ranges | 500 `{"title":"Internal Server Error","message":"The server encountered an unexpected condition..."}` | [V] P2 C1, D1 |
| Rate limited | 429, headers `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`; `Retry-After` only on one endpoint | [D] docs `api-docs/overview/rate-limits.md`. No 429 occurred in the probes. |
| Unreachable external calendar (busy times) | 424 | [D] |
| Plan limit | 403 with code `feature_not_in_plan`, or `field_locked` for an admin-locked field (documented on event type `PATCH`) | [D] |

Documented statuses overall: 400, 401, 403, 404, 429, 500. [D]

### 4.2 Is a write all-or-nothing?

- A **single** `PATCH` is applied as a whole or not at all: every refusal in P2 and P3 left the schedule exactly as it was (read-back compared to the prior state, "nothing changed"). [V]
- One request holding a valid change and an invalid one (a new date rule plus an overlapping date rule) returned 500 and kept **nothing**, including the valid part (P2 D1). [V] This was tested only with the overlap case that returns 500; a mix with a 400 case was not run.
- Atomicity does not extend **across calls**. Each add, edit and remove is its own `PATCH`, and a concurrent change is overwritten (section 6).
- The 500 returned for overlaps can not be told from a Calendly outage by status alone. [V]

## 5. Finding the Calendly user

- Your own user: `GET /users/me` (scope `users:read`). Returns `uri`, `name`, `email`, `timezone`, `current_organization`, and more. [V] P1.
- A member by email: `GET /organization_memberships?organization=<org uri>&email=<email>` (scope `organizations:read`). Returned exactly one match for a known email. Each item has `role` (`owner`, `admin`, `user`), `user` and `organization`. [V] P1; filters `user`, `organization`, `email`, `role`, `count`, `page_token` [D].
- List members: the same endpoint with `organization` only, paged by keyset pagination (section 8). [V] P1 (3 members over 2 pages at `count=2`).
- The event type, if needed: `GET /event_types?user=<user uri>` (scope `event_types:read`). [V] P1. The event type resource has no availability fields; availability is read from `GET /event_type_availability_schedules`. [V] P1.
- Inviting users: `POST /organizations/{uuid}/invitations` (scope `organizations:write`). [D] Not run.
- `GET /users/{uuid}`: listed in the scope catalog, page not read. [D, unread]

## 6. Detecting changes made elsewhere (spec R5)

- No `updated_at` on the schedule resource. [V] P1; [D].
- The schedule's `GET` (list and by UUID) returns an `ETag` response header; it **changes** when the rules or timezone change, and stays **unchanged** for a no-op write or a refused write. [V] P1, P2.
- **`PATCH` does not enforce `If-Match`.** A write with a stale ETag (F2), with a nonsense ETag (F4) and with the current ETag (F3) all returned 200 and were applied. [V] P2.
- The docs document no conditional-request support, and no webhook event for availability changes (events cover invitees, event types, contacts, routing forms, recaps; none for schedules). [D] `api-docs/calendly-api/webhooks/create-webhook-subscription.md`.
- Another way to compare "what the Clinician last saw" with Calendly's current rules is to read the schedule before writing. It is a read followed by a separate write, so there is a window between them. [V] consequence of the above (writes are unconditional).

## 7. Authentication

| Option | What the docs and probes show |
|---|---|
| **Personal access token (PAT)**, created in Calendly's developer tools | You choose scopes; the token is shown once; up to 10 per account. "If you are an organization admin, the tokens that you create give access to Calendly data for everyone in your organization." [D] `docs/authentication/how-to-authenticate-with-personal-access-tokens.md`. Scopes are enforced on PATs: a token without `organizations:read` got 403 `Insufficient scope` with `required_scopes: ["organizations:read"]`. [V] P1 step 2, first PAT (section 4.1). An admin's PAT could **read** another member's availability schedule (200, one schedule). [V] P1 step 8. Whether it can **write** another member's schedule: **not tested**. [D] The create, update and get-by-UUID schedule endpoints take no `user` parameter, so a schedule is addressed by its UUID alone. Event type availability `PATCH` takes an `availability_rule.user`, which only admins and owners may set for another user. |
| **OAuth app** (authorization code with PKCE `S256`; server apps also send a client secret) | [D] `docs/authentication/creating-an-oauth-app.md`. Authorize at `https://auth.calendly.com/oauth/authorize`, token at `https://auth.calendly.com/oauth/token`. Sandbox apps may use `http://localhost`; production apps need https. "Only 8 OAuth tokens per user can be requested within a span of 1 minute." The docs do not say whether an OAuth token authorised by an organisation admin reaches other users' schedules. Not tested. |
| **Service account** | Not documented in any page read. [D] Not testable on the temporary account. |

Scopes (catalogue [D] `docs/authentication/scopes.md`; "a `:write` scope implicitly includes the corresponding `:read` scope"; legacy tokens keep full access):

| Need | Scope |
|---|---|
| Identify the user | `users:read` |
| Find a user by email, list members, read roles | `organizations:read` |
| Read and write schedules | `availability:write` (includes `availability:read`) |
| Read event types | `event_types:read` |
| Write event type availability only | `availability:write` |
| Invite users (not needed for the hours) | `organizations:write` |

These four scopes (`users:read`, `organizations:read`, `availability:write`, `event_types:read`) were used for P1 to P3, and worked. [V] A narrower token (only `availability:write`) was not tried.

Admin rights: the organisation role is returned per member (`owner`, `admin`, `user`) [V]. The docs name the admin or owner role for org-level webhooks and for event-type availability on another host; for schedule endpoints they name none. [D]

Which option fits a service acting for many Clinicians, from the facts above:

- **Org-admin PAT (one token):** the only option that showed cross-user reach, and only for **reads** [V]. Writes for other users are unverified. Docs state org-wide data access for an admin's PAT [D].
- **OAuth per Clinician:** each Clinician would authorise their own account, so reach to their own schedule is not in doubt [D]; it needs an app, PKCE flow, and token storage and refresh per Clinician. Not tested.
- **Service-account user's token** is the intended replacement for the temporary account; behaviour to be checked per section 12.

The choice and its trade-offs belong to Task 003.

## 8. Rate limits and pagination

- **Rate limits**, per user: 500 requests per user per minute on paid plans, 50 on Free. [D] `api-docs/overview/rate-limits.md`. On the temporary account every response carried `x-ratelimit-limit: 50`, `x-ratelimit-remaining` (decreasing by one per call), `x-ratelimit-reset: 60` and `x-ratelimit-tier: free`. [V] P1, P2. The limit is attached to the **user the token belongs to**, so a service using one token for many Clinicians shares one bucket. [D] by "user-based"; not tested with many callers.
- Other limits: 8 OAuth tokens per user per minute; per-endpoint limits on Create Event Invitee and Delete Contact. [D]
- 429 body, `Retry-After` and reset behaviour were not observed. [D] says `X-RateLimit-Reset` is in seconds (typically 60).
- **Pagination**, keyset: query `count` and `page_token`; response `pagination` with `count`, `next_page`, `next_page_token`, `previous_page`, `previous_page_token`. [V] P1 (memberships and event types). Maximum `count`: not stated in the docs read, not tested.
- `GET /user_availability_schedules` returns `collection` with no pagination object. [V] P1. `GET /user_busy_times` does not use keyset pagination and is limited to a 7-day range [D].
- A response also set a cookie (`Set-Cookie` header). [V] P1 header list.

## 9. Not testable on the temporary account

| What | Why |
|---|---|
| Whether a service credential can **write** another user's schedule | Not tested: the user decided not to run the write to another member's schedule. Docs are silent. |
| Service-account behaviour and rights | No service account exists yet; docs silent. |
| Plan-dependent features | The temporary account's plan is not known; `x-ratelimit-tier` said `free`. `feature_not_in_plan` 403s were not seen. |
| Paid-plan rate limit (500 per minute) | The probes ran at 50. |
| 429 behaviour | Never reached. |
| DST gaps and repeats (spec T3) | The docs say nothing. `GET /event_type_available_times` is limited to 31 days, and no major timezone had a DST change inside that window on the test date. |
| Event type availability writes | Not run. |
| Schedule creation (`POST`) | Not run; creates a schedule that cannot be deleted. |
| What Calendly does with date rules that have fallen into the past | The account had none. |
| Narrower scope sets, token expiry and revocation | Not exercised. |

## 10. Answers to the specification's open questions

| # | Question | Answer |
|---|---|---|
| 1 | Time step and maximum ranges per day | No step is enforced: 5-minute and 10:07 starts accepted [V]. 47 ranges per day accepted; no maximum found [V]. |
| 2 | `24:00` as an end; touching ranges | `24:00` refused with 400; `23:59` accepted [V]. Touching ranges accepted [V]. |
| 3 | Date-specific Hours up to 12 months ahead; unavailable single date | Dates up to 800 days ahead accepted, so no limit at 12 months [V]. A date with `intervals: []` is accepted [V]. |
| 4 | Whole-week save all-or-nothing | Within one `PATCH`, yes for every refusal tested [V]. A whole-rule-set replacement, so each write carries all rules [V]. Across several calls, no. |
| 5 | DST; timezone change | Timezone change keeps the wall-clock hours [V]. DST handling: not known [D silent]. |
| 6 | Detecting changes for the stale-save check | `ETag` on `GET`, changes with the rules; `PATCH` ignores `If-Match` [V]. No `updated_at`, no webhook [D]. |
| 7 | Finding the Calendly user ID | `GET /organization_memberships?organization=...&email=...` [V]. |

## 11. Decision record

Writing Weekly Hours and Date-specific Hours is possible through the API [V]. There are no options for the user to decide on (a dedicated event type per clinician, or a change of Initiative scope, are not needed). Decision recorded: **none required**. Which credential reaches other Clinicians' schedules is open and handed to Task 003 with the checklist below.

## 12. Re-verification checklist for the service account

Re-run these with the service account's token (`Calendly:AccessToken`) in the real organisation. Items 1 to 4 are the ones that decide the design.

1. **Write to another user's schedule (from docs only; the temporary account's admin could read, not tested for write).** With the service account's token, `PATCH /user_availability_schedules/{uuid}` on a Clinician's schedule with the same rules and timezone it already holds (a no-op), then with a real change; confirm 200 or the exact refusal and body. Repeat for each organisation role the Clinicians hold (owner, admin, user).
2. **Read another user's schedule**, and list schedules for a user: `GET /user_availability_schedules?user=...` returns that user's schedules (200 on the temporary account).
3. **Required scopes and rights:** which scopes and which organisation role the service account needs. Try the minimum (`users:read`, `organizations:read`, `availability:write`, `event_types:read`), then remove one at a time; record the 403 bodies. Confirm what `403` and `401` look like for each cause (missing scope, user not in organisation, revoked or expired token).
4. **Organisation access:** `GET /organization_memberships?organization=...&email=...` finds each Clinician by email; check the result when the user is not in the organisation, has been removed, or is invited and not yet accepted.
5. **Plan-dependent features:** the plan of the real organisation, whether `x-ratelimit-tier` reflects the plan, any `feature_not_in_plan` or `field_locked` 403, and whether admin-locked settings affect schedules or event types.
6. **Rate limit:** the limit shown in `x-ratelimit-limit` for the service account's user (500 expected on a paid plan); whether all Clinicians' calls share that one bucket; the 429 body and headers including `Retry-After`.
7. **Overlapping ranges return 500** (and a valid plus invalid mix is not applied). Re-run with the service account to see whether the status is the same, and run a mix of a valid change with a 400-type invalid one.
8. **ETag and `If-Match`:** re-check that `PATCH` still ignores `If-Match` and that the `ETag` still changes on a real change and not on a no-op or refused write.
9. **Date rules in the past:** after a date has passed, what `GET` returns for it, and whether resending it is refused.
10. **DST:** within 31 days of a DST change, set a range across the missing and repeated hour for a schedule in that zone and read `GET /event_type_available_times`; check T3.
11. **Timezone change:** repeat the timezone change on a schedule that has date rules and several ranges; confirm wall-clock text is kept for both kinds.
12. **Default schedule and event types:** confirm a Clinician's event types use the schedule that is written (`GET /event_type_availability_schedules` after a write), including a Clinician with several schedules or event types whose `availability_setting` is not `host`.
13. **Delete and create:** `DELETE` on a schedule (the docs list none; the temporary account answered 403 on an unknown UUID) and `POST` of a schedule (not run).
14. **Cookie header:** the response sets a cookie; confirm the service need not keep it.
15. **Token life:** expiry and revocation of the service account's token, and what the service sees when it is revoked (docs: revoked when the login email, password or login method changes).
