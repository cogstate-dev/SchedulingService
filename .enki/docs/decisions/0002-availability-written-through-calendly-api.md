# Availability is written through the Calendly API; no read-only fallback

Status: accepted (Initiative Owner approved the integration design, 2026-12-19).

Calendly API v2 supports writing Weekly Hours and Date-Specific Hours (`POST`/`PATCH /user_availability_schedules`, scope `availability:write`, added 2026-11-17). Manage Availability therefore stays editable. The SchedulingService authenticates to Calendly with an org-admin personal access token held in secret configuration, never committed. If an admin token cannot write other members' schedules, switch to per-Clinician OAuth rather than a read-only screen.

Open (deferred by the Owner): Clinician authentication and the clinician-to-Calendly mapping.
