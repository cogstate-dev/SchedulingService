# Domain

Project-specific terms for OLAP. Use them consistently in code, docs and Tasks.

## Language

**OLAP**:
The product name. Formerly called CTOP.

**Scheduling Service**:
The OLAP service that manages Clinician availability through Calendly.

**Calendly**:
The external scheduling system that holds each Clinician's hours. It is the source of truth; OLAP never is.

### Availability

**Clinician**:
A person who conducts assessment sessions and whose working hours OLAP manages. Identified only by an OLAP Clinician ID and, through the Calendly Link, a Calendly user ID.

**Calendly Link**:
The one-to-one association between a Clinician and a Calendly user, maintained by an OLAP Administrator.

**Administrator**:
An OLAP user who manages Calendly Links and may read every Change Log entry.

**Time Range**:
A start time and a later end time within a single day, in the Clinician Timezone.

**Weekly Hours**:
For each weekday, zero or more Time Ranges when a Clinician is available. A weekday with no Time Ranges is Unavailable.

**Date-specific Hours**:
Time Ranges for one calendar date that replace the Weekly Hours on that date. A date with none is Unavailable.

**Unavailable**:
A weekday or date on which a Clinician has no Time Ranges.

**Clinician Timezone**:
The timezone in which a Clinician's hours are expressed, shown and stored.

### Change history

**Change Attempt**:
A Clinician's request to change their hours or timezone, whatever its outcome.

**Change Log**:
The record of every Change Attempt: who, when, before and after values, and outcome (Saved, Refused, Rejected by Calendly, Failed or Unconfirmed).
