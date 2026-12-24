# View Availability prototype

Clickable prototype of the read-only View Availability screen in the CTOP Setup Application's stack (React + TypeScript + Vite, plain CSS), running against the existing mock `AvailabilityClient`. It imports the application's real components in place (`MeetingTimes`, `ManageAvailability`, the mock client, the CSS); nothing under `manage-availability-ui/` is modified. Approved design; see `../view-availability-design.md`.

## Run

From `manage-availability-ui/` (after `npm install`), in a shell whose path has an uppercase drive letter:

```
npx vite --config ../.enki/initiatives/clinician-availability-integration/artifacts/view-availability-prototype/vite.config.ts
```

Open http://localhost:5174. View Availability is the landing page; the sidebar reaches Manage Availability and Home, and "Edit availability" on the View screen goes to Manage. Other View states: add `?state=loading`, `?state=empty`, `?state=error` (load failure) or `?state=mtError` (meeting-times failure) to the URL.

## Files

| File | Role |
| --- | --- |
| `src/ViewAvailability.tsx` / `.css` | The proposed screen: Weekly Hours, Date-Specific Hours (each says which weekly hours it replaces), Next 14 days (override days highlighted), Available Meeting Times (the app's own component) |
| `src/main.tsx` | Prototype shell: the app sidebar plus the proposed "View Availability" entry above Manage Availability, and seeded mock clients per state |
| `src/dates.ts` | Display-only helper: the hours that apply on a date. Meeting slots always come from the client |
| `vite.config.ts` | Points Vite at the app's `node_modules` and `src` |
