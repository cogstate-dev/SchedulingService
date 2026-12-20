# Clinician identity and mapping stay open; the POC uses a Configured Clinician

Status: accepted (Initiative Owner, 2026-12-20). Supersedes the "Open (deferred by the Owner)" paragraph of 0002; the rest of 0002 (writing through the Calendly API, admin PAT, OAuth contingency) stands.

For the proof of concept the SchedulingService serves one Configured Clinician and one configured Event Type, both named in configuration, with the caller resolved behind a single abstraction. The CTOP identity provider and the Clinician-to-Calendly mapping strategy are not confirmed, so none is chosen: no email lookup, no mapping table, no configuration-based mapping, no Event Type discovery. These are decided at the real CTOP integration. The requirement that a Clinician sees and changes only their own availability is not met by the POC.

Real-account tests run locally only, opt-in, and are skipped when no token is configured; CI uses the stubbed Calendly boundary. The admin-token probe is pending, and the choice between admin PAT and per-Clinician OAuth waits for it.

Rejected for now: choosing a provider or mapping strategy before the estate's identity provider is known; running real-account tests in CI.

Details and options: `.enki/initiatives/clinician-availability-integration/artifacts/clinician-identity-design.md`.
