# Calendly holds the master copy of availability

Status: accepted (Initiative Owner, clinician-availability-integration).

Calendly remains the booking engine and has no availability webhooks, so a service-owned copy would drift unnoticed. The SchedulingService stores no availability; it reads and writes the Clinician's Calendly Schedule on demand.

Rejected: SchedulingService database synced to Calendly (sync and drift problems).
