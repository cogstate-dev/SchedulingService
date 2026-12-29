# Availability screens prototype

Clickable Storybook prototype of the clinician availability screens: the weekly hours editor and the date-specific hours
editor, reproducing the user's UI snapshot. It runs on fixture data only: no backend and no Calendly calls.

## Run

```
npm install
npm run storybook      # http://localhost:6007
npm run typecheck
```

## Stories (`Availability`)

| Story | State |
|---|---|
| Viewing | The snapshot. Add and remove ranges, mark a weekday unavailable (remove its last range), then Save; add, edit and remove date-specific hours. |
| SaveInProgress | A save that never finishes: spinner, controls disabled. |
| CalendlyRejects / CalendlyFails | Calendly refuses the change / is unreachable; the draft reverts to what Calendly holds. |
| ValidationErrors | Overlapping ranges refused beside the day. |
| StepRefusal | An off-step time (10:07am) refused: "Times must be in 15-minute steps." |
| EndOfDay | 11:59pm is the one allowed off-step time, as the end of a day. |
| AddDateHours | Add dialog: past date, more than 12 months ahead, or a date that already has hours are refused. |
| PastDate | A past date is read-only: not listed, and adding it is refused. |
| NoDateHours | Empty date-specific list. |

## Design notes

- Plain MUI 5 in the snapshot's dark style, not `@cogstate-dev/common-components-ui`, which needs a registry token to
  install. The production `ui/` package is meant to use that library.
- The copy icon on each weekday row is shown dimmed and does nothing: copy-to-days is out of scope; the icon only keeps
  the layout.
- Added beyond the snapshot, in its style: Save and Cancel under the weekly hours (the whole week is saved at once), the
  add/edit dialog for date-specific hours, success and error banners, per-day validation messages, a "Saving..." state, and
  a "Times are in your timezone" line.
- Fixture "today" is 2026-12-29 (`src/model.ts`), so the date-specific example is 2027-01-08 rather than the snapshot's
  Dec 18, 2026, which is in the past. Hours may be set from today to 12 months ahead.
- Times are in 15-minute steps; the only exception is 11:59pm as the end of a day (Calendly rejects 24:00).
- `src/icons.tsx` holds the six icons used, so `@mui/icons-material` is not needed.
- The fake save is controlled by the `save` story argument (`saved`, `rejected`, `failed`, delay).
