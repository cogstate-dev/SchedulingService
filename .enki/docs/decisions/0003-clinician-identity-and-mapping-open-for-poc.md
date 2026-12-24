# Clinician identity and mapping stay open; the POC uses a Configured Clinician

Status: accepted (Initiative Owner, 2026-12-20). Supersedes the "Open (deferred by the Owner)" paragraph of 0002; the rest of 0002 (writing through the Calendly API, admin PAT, OAuth contingency) stands.

For the proof of concept the SchedulingService serves one Configured Clinician and one configured Event Type, both named in configuration, with the caller resolved behind a single abstraction. The CTOP identity provider and the Clinician-to-Calendly mapping strategy are not confirmed, so none is chosen: no email lookup, no mapping table, no configuration-based mapping, no Event Type discovery. These are decided at the real CTOP integration. The requirement that a Clinician sees and changes only their own availability is not met by the POC.

Real-account tests run locally only, opt-in, and are skipped when no token is configured; CI uses the stubbed Calendly boundary. The Owner declined the admin-token probe for now (2026-12-20). Consequences: the credentials decision (admin PAT vs per-Clinician OAuth) stays open, and no Save may be done against a real Calendly account until the probe result is recorded in the artifact.

## Deferred by the Owner for the POC

Sections 3.1 to 3.5 of the artifact are explicitly deferred by the Owner (2026-12-20). Reason: the POC uses one Configured Clinician, so none of them is needed to run it. What would reopen each:

- **3.1 Clinician sign-in and caller identification:** the CTOP identity provider is confirmed, or the service is to be exposed beyond a development or demo environment.
- **3.2 Own-data enforcement:** reopens with 3.1, or when a second Clinician needs to use the service.
- **3.3 Clinician-to-Calendly mapping and provisioning:** a second Clinician is to be served, or the mapping strategy is confirmed with the owners of the estate.
- **3.4 Calendly credentials:** the probe result is recorded (which needs the Owner to agree to run it); required before any Save against a real Calendly account or any other member's schedule is touched.
- **3.5 Event Type for Available Meeting Times:** a second Clinician is to be served, or the mapping store from 3.3 exists.

Rejected for now: choosing a provider or mapping strategy before the estate's identity provider is known; running real-account tests in CI.

Details and options: `.enki/initiatives/clinician-availability-integration/artifacts/clinician-identity-design.md`.
