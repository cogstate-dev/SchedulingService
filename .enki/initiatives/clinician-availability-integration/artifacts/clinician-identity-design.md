# Clinician identity and Calendly mapping design

Status: **POC stand-in, real decision open. Approved by the Initiative Owner (2026-12-20)** as "deferred, with options" for the POC, including own-data enforcement deferred together with sign-in. The admin-token probe is **declined by the Owner for now** (2026-12-20).

This Artifact records what the proof of concept (POC) uses today, the options known for each decision that is deferred to the real CTOP integration, and that the admin-token probe was declined for now and has not been run. It decides nothing beyond the POC stand-ins and the test location. Real decisions are made when the CTOP identity provider and the Clinician-to-Calendly mapping strategy are confirmed. Owner answers were given on 2026-12-20.

## 1. Summary

| Decision | POC status | Real decision |
|---|---|---|
| Clinician sign-in and caller identification | **Stand-in:** one Configured Clinician, no sign-in | **Open** |
| Own-data enforcement | **Stand-in:** structural (no Clinician id in the API, one Configured Clinician); requirement unchanged | **Open** (depends on sign-in) |
| Clinician-to-Calendly mapping and provisioning | **Stand-in:** Calendly user URI in configuration for the one Configured Clinician; no mapping strategy introduced | **Open** |
| Calendly credentials (admin PAT vs per-Clinician OAuth) | **Admin PAT** as in 0002; contingency unchanged | **Open**, gated by the probe |
| Event type for Available Meeting Times | **Stand-in:** the configured "POC Test Meeting" Event Type, by its URI in configuration | **Open**; keep configurable |
| Where real-account tests run | **Decided (Owner):** local only, opt-in, skipped without a token | Revisit a nightly job later |
| Admin-token probe | **Declined by the Owner for now** (2026-12-20); not run | Run with the Owner before real credentials are decided or any Save against a real Calendly account |

## 2. What is configured now (POC)

Per Task 003, settled at planning: the service serves one Clinician named in configuration, with typed options in Infrastructure:
- `Calendly:BaseUrl` (default `https://api.calendly.com`)
- `Calendly:AccessToken` (secret, never committed or logged)
- `ConfiguredClinician:CalendlyUserUri`
- `ConfiguredClinician:EventTypeUri` (added by Task 005; the "POC Test Meeting" Event Type)

No Clinician identifier is accepted in routes, query or body. Caller-to-Clinician resolution sits behind one Application abstraction (for example `ICurrentClinician`), so the real mechanism replaces it without touching callers.

Consequences of the stand-in, stated so nobody mistakes the POC for the finished system:
- Every caller sees and changes the same Clinician's availability. The Initiative criterion "a clinician can see and change only their own availability" is **not met** by the POC and stays open.
- The service is not safe to expose beyond a development or demo environment until real identity is added.

## 3. Decisions deferred to the real CTOP integration

Each entry lists the options known today. None is chosen. "Fits the seam" means it can replace the POC stand-in behind the abstraction above without changing the API contract in the integration design (D3).

### 3.1 Clinician sign-in and caller identification
The requirement stands (integration design D4): resolve the caller to exactly one Clinician; never accept a Clinician identifier from the request.

| Option | Notes |
|---|---|
| OIDC bearer JWT from the estate's identity provider, provider-agnostic | CTOP Setup Application signs in with the provider (authorization code with PKCE); the service validates issuer and audience from options and takes one stable claim as the caller. Fits the seam. Needs the provider to be confirmed. |
| Provider-specific (for example Microsoft Entra ID) | Same shape with that provider's claims and client library. Only sensible once the provider is confirmed. |
| Network or gateway-level identity (reverse proxy sets a trusted header) | Fits the seam if the estate already has such a gateway; the service must reject requests not coming from it. Unconfirmed. |

Open question for the Owner: which identity provider the CTOP estate uses (answered "not sure").

### 3.2 Own-data enforcement
Whatever the sign-in choice, the service derives the Clinician only from the authenticated caller, and the API keeps no Clinician id. Options differ only in the claim used and where the check lives (authentication middleware plus the Application abstraction is the intended place). Decide together with 3.1.

### 3.3 Clinician-to-Calendly mapping and provisioning
Identifier, storage and provisioning are all open.

| Option | Storage | Provisioning | Trade-off |
|---|---|---|---|
| Match by email through `GET /organization_memberships` | None (optionally cached in memory) | None; the Clinician must exist in the Calendly organization with the same email | Simple; breaks if emails differ or change; needs the admin token. |
| Mapping table in a service database | Service database | An administrator maintains rows | Robust to email changes; adds a database although the service stores no availability today (0001). |
| Mapping in configuration | Configuration | A deployment per onboarding | No database; poor scaling. |
| Calendly user URI carried as an identity-provider claim | Identity provider | Maintained in the provider | Fits the seam; depends on the provider supporting custom claims. |

Not introduced in the POC, by the Owner's instruction.

### 3.4 Calendly credentials
Current position (0002, unchanged): org-admin PAT in secret configuration. Contingency: per-Clinician OAuth if the admin token cannot read and write other members' schedules. The choice is gated by the probe (section 4), which the Owner has declined for now. While there is one Configured Clinician, the token can belong to that Clinician or to an admin; the probe is only needed once other members' schedules are touched. Real creation of a schedule for another member by an admin PAT is not assumed to work (create says "authenticated user").

### 3.5 Event Type for Available Meeting Times
POC: the configured "POC Test Meeting" Event Type URI. It must use the Clinician's schedule with `availability_setting` of `host`.

| Option | Notes |
|---|---|
| Configured Event Type URI per environment (POC) | Predictable; one Clinician only. |
| Event Type URI stored per Clinician | Needs the mapping store from 3.3 and an admin step. |
| Discover the single active, solo, host-mode Event Type that uses the Clinician's schedule | No setup per Clinician; ambiguous when zero or several match, so it would need a clear error (for example 409). |
| Naming convention on Event Types | Needs a convention in Calendly and admin discipline. |

Keep the Event Type URI configurable regardless of the real choice.

### 3.6 Where real-account tests run (D8) — decided
**Local only, opt-in, skipped when no token is configured** (Owner). Developers run them with a token in user-secrets; CI uses only the stubbed Calendly boundary. Rationale: tokens stay off CI, no rate-limit exposure, no build dependency on an external service. Revisit a nightly job if Calendly API drift becomes a concern. Rejected for now: nightly CI job (secret handling and a dedicated test member), every CI run (slow, rate-limited, external dependency).

## 4. Admin-token probe — declined for now
The Initiative Owner declined to run the probe for now (2026-12-20). It has not been run, and no results exist.

**Consequence of declining:**
- The credentials decision (admin PAT vs per-Clinician OAuth, 3.4) stays open.
- No Save may be done against a real Calendly account until the probe result is recorded here.

If the Owner later agrees to run it, with the Owner's agreement, a token and a non-production member they supply, and the schedule restored afterwards, it answers:

1. Can an org-admin PAT `GET` and `PATCH` another member's `user_availability_schedules`?
2. Do real responses omit `date` on `wday` rules? (Documentation examples contradict the schema text; Task 003 already ignores a stray `date`.)
3. What is the PAT expiry?

Results go here and in Task 007's outputs, never tokens or code.

| Question | Result |
|---|---|
| Other members' schedules readable | *not yet known* |
| Other members' schedules writable | *not yet known* |
| `date` present on `wday` rules in real responses | *not yet known* |
| PAT expiry | *not yet known* |

Consequence while declined: the rows above stay "not yet known". Reads and the stubbed Calendly boundary are unaffected, but Saves are not run against a real Calendly account, so Task 004's real-account verification and the credentials decision (3.4) cannot be settled.

## 5. Where changes land (when the real decisions are made)
Not done now; no production code was written for this Artifact.

- **SchedulingService (Api):** authentication middleware and registration in `Identity/`; reads the caller and exposes it to the Application abstraction.
- **SchedulingService.Application:** the `ICurrentClinician` abstraction (introduced by Task 003); a Clinician-to-Calendly user lookup port if mapping is needed.
- **SchedulingService.Infrastructure:** the implementation of that lookup (organization memberships, database or configuration); per-Clinician token handling only if OAuth is required.
- **TestSupport and test projects:** a fake current Clinician; stubbed identity for Api tests; real-account tests tagged opt-in.
- **CTOP Setup Application (`manage-availability-ui/`):** sign-in and token acquisition, attaching the credential in `HttpAvailabilityClient`, handling 401/403 and 404 "Clinician not mapped" as states. The `AvailabilityClient` interface is unchanged.

## 6. Candidate vertical increments (suggestions, not Tasks)
1. **Admin-token probe** with the Owner, recording results here; unblocks 3.4 and Task 004 real-account verification.
2. **Confirm the CTOP identity provider and mapping strategy** with the owners of the estate; this turns 3.1 to 3.3 into decisions.
3. **Real sign-in end to end:** the chosen provider, the service validating the caller, `ICurrentClinician` replaced, and a test proving a second caller cannot reach the first's availability.
4. **Clinician mapping and provisioning** for the chosen strategy, including the 404 "Clinician not mapped" path in the UI.
5. **Per-Clinician Event Type** once the mapping store exists, or the discovery rule if chosen.
6. **Nightly real-account job**, only if the Owner wants it later.
