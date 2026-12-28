# SchedulingService
CTOP Service to schedule availability of clinicians using Calendly API integration

## Structure

```
.enki/                          Enki docs, schemas and Initiatives (work records)
.github/workflows/              CI
SchedulingService/
  SchedulingService.slnx
  SchedulingService.Api/            ASP.NET Core API (controllers, filters, middleware, identity)
  SchedulingService.Application/    Use cases, abstractions, models, validators
  SchedulingService.Domain/         Entities, enums, rules, exceptions (no outward dependencies)
  SchedulingService.Infrastructure/ Persistence, Calendly integration, configuration
  Domain.UnitTests/ Application.UnitTests/ Api.UnitTests/
  Infrastructure.UnitTests/ Infrastructure.IntegrationTests/
validate.ps1                    lint + build + test (see AGENTS.md)
```

Dependencies point inward: Api -> Infrastructure -> Application -> Domain.

## Validate

```powershell
.\validate.ps1
```
