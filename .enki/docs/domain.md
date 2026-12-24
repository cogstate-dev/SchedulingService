# Cogstate CTMS

## Language

**CTOP Setup Application**:
A new application, built from scratch, in which clinicians and administrators configure their setup; the home of the single availability screen, which has View Availability and Manage Availability as its two modes.

**Clinician**:
A person who conducts meetings and whose availability is managed.

**Manage Availability**:
The edit mode of the availability screen, in which a Clinician changes their Weekly Hours and Date-Specific Hours in place, then saves or cancels; Cancel discards unsaved changes.

**Weekly Hours**:
A Clinician's recurring availability for each day of the week, Monday to Sunday; a day is either unavailable or available during one or more Time Ranges.

**Time Range**:
One start and end time within a day, during which a Clinician is available; the Time Ranges of one weekday do not overlap, though one may end exactly when the next starts.

**Date-Specific Hours**:
Availability for one particular calendar date that overrides the Weekly Hours for that date.

**Save Availability**:
The action that stores a Clinician's complete Weekly Hours and Date-Specific Hours in one step.

**Available Meeting Times**:
The meeting slots that result from a Clinician's Weekly Hours and Date-Specific Hours.

**Calendly Schedule**:
A named set of weekly and date-specific hours in a Clinician's Calendly account, in one time zone; the thing that holds a Clinician's availability.

**Event Type**:
A kind of meeting a Clinician offers for booking in Calendly; Available Meeting Times are the bookable slots of one Event Type.

**Configured Clinician**:
The single Clinician a proof-of-concept deployment acts for, named by its setup instead of by who is signed in.

**Clinician Mapping**:
The link between a Clinician in the CTOP estate and that person's user in Calendly.

**View Availability**:
The read-only default mode of the availability screen, in which a Clinician sees their saved Weekly Hours and Date-Specific Hours without being able to change them; the counterpart of Manage Availability, entered from it by saving or cancelling.
