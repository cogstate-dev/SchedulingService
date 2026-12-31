import type { Meta, StoryObj } from '@storybook/react';
import { AvailabilityScreen } from './AvailabilityScreen';
import { fixtureDates, fixtureWeek } from './model';

// Every state of the specification is reachable on fixture data. "Viewing" is the interactive default: edit, then Save.
const meta: Meta<typeof AvailabilityScreen> = { title: 'Availability', component: AvailabilityScreen, parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj<typeof AvailabilityScreen>;

/** Matches the snapshot. Edit, add and remove ranges, mark a day unavailable, then Save; add, edit or remove date hours. */
export const Viewing: S = {};
/** Every save is held in progress (spinner, controls disabled). Change a time, press Save. */
export const SaveInProgress: S = { args: { save: { outcome: 'saved', delayMs: Infinity } } };
/** Calendly refuses the change: the draft reverts to what Calendly holds. Change a time, press Save. */
export const CalendlyRejects: S = { args: { save: { outcome: 'rejected', delayMs: 600 } } };
/** Calendly unreachable or errors: "Nothing was changed". Change a time, press Save. */
export const CalendlyFails: S = { args: { save: { outcome: 'failed', delayMs: 600 } } };
/** Overlapping ranges on Thursday, already edited: press Save to see the validation refusal beside the day. */
export const ValidationErrors: S = {
  args: { initialDraft: fixtureWeek().map((d, i) => (i === 4 ? [{ start: 540, end: 720 }, { start: 660, end: 840 }] : d)) },
};
/** Add dialog open: try a past date, a date beyond 12 months, or a date that already has hours (Jan 8, 2027). */
export const AddDateHours: S = { args: { initialDialog: 'add' } };
/** Date-specific list empty. */
export const NoDateHours: S = { args: { initialDates: [] } };
/** Calendly holds an off-step time (Monday starts 10:07am, e.g. edited in Calendly directly). Press Save: "Times must be in 15-minute steps." */
export const StepRefusal: S = {
  args: { initialDraft: fixtureWeek().map((d, i) => (i === 1 ? [{ start: 607, end: 720 }] : d)) },
};
/** The only off-step time allowed is 11:59pm as the end of a day. Set Wednesday's end to 11:59pm and Save: it is accepted. */
export const EndOfDay: S = {
  args: { initialDraft: fixtureWeek().map((d, i) => (i === 3 ? [{ start: 540, end: 1439 }] : d)) },
};
/** A past override (Dec 18, 2026) is read-only: it is not in the list, and adding or changing that date is refused. Press Save. */
export const PastDate: S = {
  args: { initialDates: [{ date: '2026-12-18', ranges: [{ start: 540, end: 660 }] }, ...fixtureDates()], initialDialog: 'add', initialDialogDate: '2026-12-18' },
};
