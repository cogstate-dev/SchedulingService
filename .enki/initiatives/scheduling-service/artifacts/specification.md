# Clinician availability: specification

Behaviour of clinician availability in OLAP (formerly CTOP). Behaviour only: Calendly endpoints, auth, data model, API shape and persistence belong to the research and architecture Tasks. Where a rule depends on what Calendly supports, the intended behaviour is stated and the dependency is listed under [Open questions](#open-questions).

Terms (Clinician, Weekly Hours, Date-specific Hours, Time Range, Unavailable, Change Log, Change Attempt, Clinician Timezone, Calendly Link) are defined in `.enki/docs/domain.md`.

**Decision status.** Rules marked *(agreed)* were decided with the user. Unmarked rules follow directly from them and from the Initiative brief.

## 1. Principles

1. Calendly is the source of truth. OLAP keeps no copy of a Clinician's hours; it reads them from Calendly every time it shows them. *(agreed)*
2. A change is saved to Calendly or it is not kept at all. There is no partial or pending state in OLAP.
3. A Clinician can read and change only their own hours.
4. Every Change Attempt is logged, whatever its outcome.

## 2. Weekly Hours

Weekly Hours are, for each of the seven weekdays, either zero or more Time Ranges. A weekday with no ranges is Unavailable.

Rules

- W1. Each Time Range has a start and an end, in the Clinician's local time of day, on the same day. Times are in 15-minute steps. *(agreed)* End may be `24:00` to mean the end of the day.
- W2. A weekday may have several Time Ranges. Ranges on one day may not overlap (see section 4).
- W3. Marking a weekday Unavailable removes all its ranges. A weekday with no ranges and a weekday marked Unavailable are the same thing.
- W4. Saving Weekly Hours replaces the whole week at once: all seven days are saved together or none are. *(agreed)*
- W5. Weekly Hours apply to every date that has no Date-specific Hours.

Worked examples

- Mon 09:00-12:00 and 13:00-17:00; Tue to Fri 09:00-17:00; Sat and Sun Unavailable. Saved, then shown back exactly so.
- Wed has no ranges. Result: Wednesday is Unavailable. Accepted.
- Refused: Thu has 09:00-12:00 and 11:00-14:00. "Thursday: 09:00-12:00 and 11:00-14:00 overlap." Nothing saved.
- Refused: Fri 10:07-12:00. "Times must be in 15-minute steps."
- W5: Weekly Tue 09:00-17:00 and no Date-specific Hours for 2027-03-16 (a Tuesday): the Clinician is available 09:00-17:00 that day. Where an override exists (2027-03-02, section 3), the weekly ranges do not apply.

## 3. Date-specific Hours

Date-specific Hours are an override for one calendar date. On that date they **replace** the Weekly Hours entirely; the weekly ranges for that weekday are not merged in. Zero ranges means the date is Unavailable.

Rules

- D1. At most one set of Date-specific Hours per date.
- D2. Add: creates an override for a date that has none. Adding to a date that already has one is refused; the Clinician edits it instead.
- D3. Edit: replaces the ranges (or Unavailable status) of an existing override.
- D4. Remove: deletes the override; that date follows the Weekly Hours again.
- D5. A single date can be marked Unavailable (an override with no ranges). This differs from Remove: the date stays an override and is closed even if the weekday is normally open.
- D6. Each add, edit or remove is its own Change Attempt, saved to Calendly on its own.
- D7. Changing Weekly Hours never touches existing Date-specific Hours.
- D8. Dates are limited as in section 4.

Worked examples

- Weekly Tue 09:00-17:00. Add Tue 2027-03-02 10:00-14:00. On that date the Clinician is available 10:00-14:00 only (not 09:00-10:00).
- Mark 2027-03-09 (a Tuesday) Unavailable. The date is closed; other Tuesdays are unchanged.
- Remove the override for 2027-03-02. That Tuesday is again 09:00-17:00.
- Refused: add Date-specific Hours for 2027-03-09 when one exists. "Hours already set for 2027-03-09. Edit them instead."
- Refused: remove Date-specific Hours for a date that has none. "No date-specific hours for that date."
- D6: The Clinician adds overrides for 2027-03-02 and 2027-03-03 in one sitting. These are two Change Attempts, two saves to Calendly and two Change Log entries. If Calendly rejects the second, the first stays saved and the second leaves nothing.
- D7: Weekly Tue changes from 09:00-17:00 to 08:00-16:00. The override on 2027-03-02 (10:00-14:00) and the Unavailable date 2027-03-09 are unchanged; other Tuesdays are now 08:00-16:00.

## 4. Validation

Validation by OLAP runs before anything is sent to Calendly. A refusal shows a message naming the day or date and the problem, saves nothing, and is logged with outcome *Refused*.

| Rule | Behaviour |
|---|---|
| Overlap | Two ranges on the same day (or date) that share any time are refused. Ranges that merely touch (09:00-12:00 and 12:00-13:00) are accepted. *(agreed)* |
| End not after start | End must be later than start. 12:00-12:00 and 14:00-09:00 are refused. |
| Crossing midnight | Refused. A range may not run past `24:00`. A Clinician wanting 22:00-02:00 enters 22:00-24:00 on one day and 00:00-02:00 on the next. *(agreed)* |
| Empty day | Allowed; means Unavailable. |
| Step | Times must be in 15-minute steps. *(agreed)* |
| Future limit | Date-specific Hours may be set from today to 12 months ahead, where today is the date in the Clinician Timezone. Dates beyond are refused. *(agreed)* |
| Past dates | Read-only. Add, edit and remove are refused for any date before today. Past overrides are not shown in the editable list. *(agreed)* |
| Invalid input | Unreadable times or dates are refused with a message naming the field. |

Worked examples (refusals)

- Mon 14:00-09:00: "End must be later than start."
- Sat 22:00-02:00: "A range cannot cross midnight. Enter 22:00-24:00 on Saturday and 00:00-02:00 on Sunday."
- Add Date-specific Hours for yesterday: "Past dates cannot be changed."
- Add Date-specific Hours 13 months ahead: "Dates can be set up to 12 months ahead (until <date>)."

Worked example (accepted): Tue 09:00-12:00 and 12:00-13:00 is saved as entered.

## 5. Timezone

- T1. Hours are wall-clock hours in the Clinician Timezone and are shown and stored that way. The timezone is shown next to the hours.
- T2. The Clinician Timezone is an IANA timezone name chosen by the Clinician and held by Calendly with the hours. An unknown name is refused.
- T3. Daylight saving. Hours stay at the same wall-clock times all year.
  - Spring forward (a local hour does not exist): the part of a range inside the missing hour is not available. 02:00-04:00 on the change day is available 03:00-04:00. *(agreed)*
  - Fall back (a local hour occurs twice): a range covering that hour is available for both occurrences. *(agreed)*
  - These days are never refused and need no special entry.
- T4. Changing the Clinician Timezone keeps the wall-clock hours and Date-specific Hours dates as they are and reinterprets them in the new zone. Example: Mon 09:00-17:00 in Europe/London becomes 09:00-17:00 in America/New_York. *(agreed)* The screen asks for confirmation first, stating this. The change is one Change Attempt and logged like any other.
- T5. Refused: a timezone change that Calendly rejects leaves the old timezone and hours as they were.

Worked examples

- Clinician in America/New_York has Sunday 09:00-17:00. On 2027-03-14 (clocks go forward) they are available 09:00-17:00 local, as on any Sunday.
- Range 01:00-04:00 on 2027-03-14 in America/New_York (02:00 does not exist): available 01:00-02:00 and 03:00-04:00 on the clock, two hours in all. *(T3)*
- Clinician moves from Europe/London to Asia/Kolkata and confirms. Hours remain 09:00-17:00, now Kolkata time.
- Refused: timezone "Mars/Olympus": "Unknown timezone."
- T5, refused: the Clinician confirms a change from Europe/London to Asia/Kolkata and Calendly rejects it. The Clinician sees "Calendly did not accept this change: <reason>. Nothing was saved." The timezone stays Europe/London, the hours are unchanged, and the Change Log records *Rejected by Calendly*.

## 6. Read-back

- R1. OLAP always shows what Calendly holds, read live on every view and after every save. *(agreed)*
- R2. After a successful save OLAP re-reads from Calendly and shows that. If Calendly stored something different from what was sent (for example normalised times), the Clinician sees Calendly's version.
- R3. If Calendly is unreachable or the read fails, OLAP shows an error ("Your hours can't be loaded from Calendly right now. Try again.") and no hours. Editing is disabled until a read succeeds. *(agreed)*
- R4. If the hours were changed in Calendly directly, the next view shows the changed hours; OLAP does not warn or reconcile.
- R5. A save is based on the hours the Clinician last saw. If Calendly has since changed, the save is refused, the current hours are shown, and the Clinician reapplies the change. *(agreed)*

Worked examples

- Clinician edits Weekly Hours in Calendly's own site, then opens OLAP: OLAP shows the new hours.
- R2: The Clinician saves Mon 09:00-17:00 and Calendly stores it as 09:00-17:00 with a different but equivalent form (or drops a range it cannot keep). After the save OLAP re-reads and shows what Calendly holds; the Change Log's after values record what Calendly holds.
- Calendly is down when the Clinician opens the screen: error message, no hours, edit controls disabled.
- Refused: Clinician saves a change from a screen opened an hour ago; Calendly hours changed meanwhile: "Your hours were changed elsewhere. The current hours are shown; please make your change again."

## 7. Save failure

A Change Attempt that passes validation can still not be saved. In every such case nothing of the change is kept in OLAP, the screen shows what Calendly holds, and the attempt is logged.

| Situation | Outcome logged | Clinician is told |
|---|---|---|
| Calendly refuses the change (for example invalid for the account) | *Rejected by Calendly* | "Calendly did not accept this change: <reason in plain words>. Nothing was saved." |
| Calendly unreachable, times out before any answer, errors | *Failed* | "The change could not be saved. Nothing was changed. Try again." |
| Save sent but OLAP cannot confirm the result (answer lost, read-back fails) | *Unconfirmed* | "We could not confirm whether this was saved. Reload to see your current hours." The screen shows Calendly's hours when they can be read, otherwise the R3 error. |
| Clinician not linked to a Calendly user | *Refused* | "Your OLAP account is not linked to Calendly. Contact an administrator." |

A multi-part save (the whole week) is all-or-nothing from the Clinician's view. If Calendly cannot guarantee that, see Open questions.

Worked examples

- Calendly returns a refusal for Mon 06:00-07:00: Clinician sees the reason, hours unchanged, log entry *Rejected by Calendly*.
- Network failure during save: error shown, hours show Calendly's previous hours, log entry *Failed*.

## 8. Change Log

Every Change Attempt creates one Change Log entry, including Refused ones.

Each entry records
- the Clinician (OLAP Clinician ID) and who made the change (the Clinician);
- the time of the attempt (UTC);
- what changed: Weekly Hours, Date-specific Hours (with the date), or Clinician Timezone, and whether it was an add, edit or remove;
- the before values (as read from Calendly at the time) and the after values (what was requested; and, if saved, what Calendly holds);
- the outcome: *Saved*, *Refused*, *Rejected by Calendly*, *Failed* or *Unconfirmed*;
- a short reason for any outcome other than *Saved* (the validation message or Calendly's reason, with no credentials).

Rules
- L1. Entries are append-only and are never edited or deleted during retention.
- L2. A Clinician reads their own entries. OLAP Administrators read all entries. Nobody else reads them. *(agreed)*
- L3. Entries are kept 7 years. *(agreed)*
- L4. The Change Log records attempts. It is not the authority on current hours; Calendly is.
- L5. Changes made directly in Calendly are not recorded.

Worked examples

- Clinician sets Mon 09:00-17:00. Entry: Weekly Hours, before Mon Unavailable, after Mon 09:00-17:00, *Saved*.
- Overlapping ranges: entry with the requested values and outcome *Refused*, reason "Thursday: 09:00-12:00 and 11:00-14:00 overlap."
- Refused: a Clinician tries to read another Clinician's log: access denied; Administrators read any.
- L1, refused: an Administrator (or anyone) asks to edit the *Refused* entry above or delete a 2-year-old entry: "Change Log entries cannot be changed or deleted." Nothing changes. After 7 years an entry may be removed by retention, not by request.
- L5: The Clinician changes Monday hours on Calendly's own site. OLAP shows the new hours at the next view, but no Change Log entry exists for that change.

## 9. Clinician identity and link

- I1. A Clinician is identified by their OLAP Clinician ID. The Calendly Link joins it to one Calendly user ID. No other personal identifier is used or stored for this. *(agreed)*
- I2. The link is one-to-one: one Clinician to one Calendly user, and a Calendly user to at most one Clinician.
- I3. An OLAP Administrator creates, changes and removes the Calendly Link; a Clinician cannot. *(agreed)*
- I4. A Clinician with no link sees a "not linked" message and cannot view or change hours.
- I5. If the linked Calendly user no longer exists in Calendly, the Clinician sees the R3 error and Administrators can relink.
- I6. Every request acts for the signed-in Clinician's own link only.

Worked examples

- Clinician C-102 is linked to a Calendly user and sees their hours. Fine.
- Refused: an Administrator links Calendly user X to C-205 when X is already linked to C-102: "That Calendly user is linked to another clinician."
- Refused: Clinician C-310 has no link and opens the screen: "Your OLAP account is not linked to Calendly."
- I5: C-102's Calendly user was deleted in Calendly. C-102 sees "Your hours can't be loaded from Calendly right now. Try again." and no hours; an Administrator relinks C-102 to a new Calendly user, after which C-102 sees that user's hours.
- I6, refused: C-102 asks for the hours of C-205 (for example by changing the Clinician ID in the request). OLAP refuses with "You can only view and change your own hours." and returns nothing. The request acts only on C-102's own link, and a refused attempt to change another Clinician's hours is not applied to either Clinician.

## Open questions

Dependencies on Calendly (to answer in the Calendly research Task):

1. Which time step and maximum number of ranges per day does Calendly accept? (W1, section 4.)
2. Can Calendly store `24:00` as an end, and ranges that touch?
3. Can Calendly store Date-specific Hours up to 12 months ahead, and an Unavailable single date?
4. Is a whole-week save all-or-nothing in Calendly? If not, how to get all-or-nothing behaviour (W4, section 7).
5. How does Calendly treat DST gaps and repeats (T3), and does it keep hours as wall-clock times when the timezone changes (T4)?
6. How are Calendly changes detected for the stale-save check (R5)?
7. How does an Administrator find the Calendly user ID to link (I3)?

Deferred by the user to a future phase, subject to further clarification and confirmation (outside the basic-functionality scope):

8. I3 has no refusal example for a Clinician trying to change their own Calendly Link.
9. R5 (stale save) has no defined Change Log outcome. Section 4 defines *Refused* as a validation refusal before anything is sent, and neither section 7 nor section 8 lists the stale-save case.
