# View Availability design

Status: **AMENDED 2026-12-22 by the Product Owner and Initiative Owner: superseded in part.** The amendment below takes precedence. The sections after it are the original approved notes, kept as history; where they conflict with the amendment, they no longer apply.

## Amendment (2026-12-22): one screen, read-only by default with inline edit

**Behavior.** View Availability and Manage Availability become one screen. By default it shows the saved Working Hours and Date-Specific Hours read-only. "Edit availability" turns the same controls on that screen editable in place: no separate page and no side panel. Edit mode has Save and Cancel:
- **Cancel** discards unsaved edits, without a confirmation prompt, and returns to the read-only view.
- **Save** uses the existing save flow and shows the existing success message ("Working hours saved.", "Date-specific hours saved.", both, or "Availability saved."). It then returns to the read-only view and shows the updated hours. A failed save shows the existing failure banner and stays in edit mode.

**Kept.** The loading, load-error (with Retry) and unsupported-schedule messages. The read-only "Time zone: <zone>" line. The Date-Specific Hours replacement wording ("Replaces your … weekly hours … on this date.") in the read-only view.

**Removed from the UI.** Available Meeting Times and the Next 14 days list. `GET /api/availability/meeting-times` stays in the SchedulingService, but no UI calls it. `AvailabilityClient` has only `loadAvailability` and `saveAvailability`.

**Navigation.** The sidebar keeps "Home" and has one "Availability" item in place of "View Availability" and "Manage Availability". There are no cross-links between view and edit, because they are modes of the same screen.

**Unchanged.** The backend, API, SchedulingService and Calendly integration.

**Superseded in the original notes below.** "What it is" (separate screen, `getMeetingTimes`); answer 1's separation of View and Manage as screens (the safe read-only default now applies to view mode); answer 2's *Next 14 days* and *Available Meeting Times*; answer 4 (sidebar entries, "Edit availability" navigating to Manage, the "View availability" link); answer 5's meeting-times states; answer 6's keep-separate recommendation; and the "Confirmed (2026-12-20)" items for the 14-day section, the sidebar order and keep-separate. The prototype in `view-availability-prototype/` is historical and is not updated.

---

## Original notes (approved 2026-12-20)

Status at the time: **APPROVED (2026-12-20).** The prototype was reviewed and approved, the notes were approved, and the keep-separate recommendation was confirmed. Confirmed defaults: View Availability is the default landing page, the Next 14 days section stays, View sits above Manage in the sidebar, and a fully unavailable Date-Specific date stays out of scope. Prototype: `view-availability-prototype/` (see its README to run it).

## What it is

A separate, read-only screen in the CTOP Setup Application showing a Clinician's Weekly Hours, Date-Specific Hours and Available Meeting Times. It reads through the same `AvailabilityClient` (`loadAvailability`, `getMeetingTimes`) as Manage Availability. No client interface change, no parallel data path.

## Answers to the questions

**1. Purpose and audience.** A Clinician uses View Availability to check what is currently set, and what will be bookable, without risk of changing it. Manage Availability is for changing it. View is the safe default; it has no inputs and no Save Availability. Both screens are for the Clinician's own availability.

**2. Content and presentation.** Same card layout and order as Manage Availability, with plain text instead of inputs:
- *Weekly hours*: seven rows, Monday to Sunday: "9:00 AM – 5:00 PM" or "Unavailable".
- *Date-Specific Hours*: upcoming entries only (today onward, since Calendly rejects past dates), sorted by date. Each row states what it replaces: "Replaces your Wednesday weekly hours (9:00 AM – 5:00 PM) on this date." Empty: "No date-specific hours."
- *Next 14 days* (new, View only): one row per day with the hours that apply; days using Date-Specific Hours are highlighted with a "Date-specific" badge. This is the calendar-style answer to "how does the override read": the weekly list shows the pattern, the 14-day list shows the result. It is a display derivation of the same loaded data; slots are never computed in the UI.
- *Available Meeting Times*: the existing `MeetingTimes` component, unchanged (grouped by date, its own loading, empty and error states).
A full month calendar grid was considered and rejected for now: more build for little gain over the 14-day list; it can follow if wanted.

**3. Time zone.** Shown exactly as on Manage Availability: "Time zone: <zone>", read-only, from the client.

**4. Navigation.** A "View Availability" entry in the sidebar, directly above "Manage Availability". An "Edit availability" button in the View header goes to Manage Availability. Recommended follow-up (a change to Manage, so outside this Task): a "View availability" link on Manage. Recommended landing: View Availability as the default page for availability, since it is the safe one.

**5. Loading, empty and error states**, same wording and pattern as Manage:
- Loading: "Loading availability…" (meeting times: "Loading available meeting times…").
- Load error: banner "Availability could not be loaded." with Retry.
- Meeting-times error: its own banner and Retry inside the card; the rest of the screen still shows.
- Empty: all days "Unavailable", "No date-specific hours.", "No available meeting times." (the prototype's "empty" state). A Clinician with nothing set sees that, not an error.
- No save states: View never saves.

**6. Both Calendly outcomes.**
- *Manage stays editable* (the approved integration design, decisions D1 and D9): **keep the two screens separate.** View is the read-only glance; Manage is the editor. They overlap (both show the data and Available Meeting Times), but merging would hide Save controls behind a mode switch and the Initiative asks for a separate screen. Cross-link as in answer 4.
- *Manage becomes read-only with a link to Calendly* (not the case today; recorded for completeness): **merge.** A read-only Manage would show the same content as View, so keeping both is duplication. Keep one screen, View Availability, with an "Edit in Calendly" button replacing "Edit availability", and retire Manage Availability from the navigation. The 14-day section and the override wording carry over unchanged.

## Observations (not decided here)

- `types.ts` cannot express a date marked fully unavailable (a Date-Specific entry always has start and end), although Calendly allows an empty interval for a date. Out of scope here (no interface change); worth raising for the integration work.
- The prototype's `?state=` URL switch exists only to show the non-default states.

## Confirmed (2026-12-20)

Default landing page, 14-day section kept, sidebar order, and keep-separate for the editable-Manage case.
