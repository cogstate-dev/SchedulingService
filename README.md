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

Set the secrets with user-secrets (the Api project already has a user-secrets id), from `SchedulingService/`:

```
dotnet user-secrets set "Calendly:AccessToken" "<your token>" --project SchedulingService
dotnet user-secrets set "ConfiguredClinician:CalendlyUserUri" "https://api.calendly.com/users/XXXX" --project SchedulingService
```

When deployed, use environment variables (`Calendly__AccessToken`, ...) or the secret store instead. Reading your own schedule with your own token is fine for a manual check; never commit a token.

### Run with the UI

```
cd SchedulingService
dotnet run --project SchedulingService --launch-profile SchedulingService.Api   # http://localhost:54638
cd ../manage-availability-ui
npm run dev                                                                     # http://localhost:5173, proxies /api to the service
```

`GET /api/availability` returns the default Calendly Schedule as the `Availability` shape (`timeZone`, seven `weeklyHours` days Monday to Sunday, `dateSpecificHours`). Failures are RFC 9457 `application/problem+json`:

| Status | When |
| --- | --- |
| 404 | The Clinician has no default Calendly Schedule |
| 409, `type` `urn:ctop:scheduling:unsupported-schedule` | The schedule has more than one interval on a weekday or date, or a date rule with no intervals; the application cannot show it without loss, so it says to manage it in Calendly |
| 429 | Calendly rate-limited the request (its `Retry-After` is passed through) |
| 502 | Calendly could not be reached or answered 401, 403 or 5xx |

`GET /health` answers 200 when the service is up.

### Tests

```
cd SchedulingService
dotnet test SchedulingService.slnx
```

Domain and Application tests use a fake `ICalendlyClient`; Infrastructure integration tests run the real Calendly client against a stub Calendly HTTP server (WireMock.Net, in `TestSupport`). The same stub runs for the Playwright end-to-end tests of the UI; see `manage-availability-ui/README.md`.
