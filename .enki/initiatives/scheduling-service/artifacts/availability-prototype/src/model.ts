// Fixture data model and the validation rules of the specification (section 4), kept tiny: a prototype checks just
// enough to show the refusal messages; the service is the real authority.
export interface Range { start: number; end: number } // minutes from midnight
export type Week = Range[][]; // index 0 = Sunday, as the snapshot lists S M T W T F S
export interface DateHours { date: string; ranges: Range[] } // date is YYYY-MM-DD

export const TODAY = '2026-12-29'; // fixture "today" in the clinician's timezone
export const EDITABLE_UNTIL = '2027-12-29';
export const TIMEZONE = 'America/New_York';
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export const fmt = (m: number) => {
  const h = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, '0');
  return `${h % 12 === 0 ? 12 : h % 12}:${mm}${h < 12 ? 'am' : 'pm'}`;
};
const fmt24 = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const stepOptions = [...Array.from({ length: 96 }, (_, i) => i * 15), 1439];
/** The 15-minute steps, plus the current value when Calendly holds an off-step time, so it can be shown and refused. */
export const optionsFor = (current: number) => (stepOptions.includes(current) ? stepOptions : [...stepOptions, current].sort((a, b) => a - b)); // 15-minute steps plus 23:59 as the last end

export const fixtureWeek = (): Week => [
  [],
  [{ start: 540, end: 690 }, { start: 780, end: 840 }, { start: 900, end: 960 }],
  [{ start: 540, end: 1020 }], [{ start: 540, end: 1020 }], [{ start: 540, end: 1020 }], [{ start: 540, end: 1020 }],
  [],
];
export const fixtureDates = (): DateHours[] => [{ date: '2027-01-08', ranges: [{ start: 540, end: 660 }] }];

export function validateRanges(label: string, ranges: Range[]): string | null {
  // 15-minute steps; the only exception is 23:59 as the end of the day (Calendly rejects 24:00).
  for (const r of ranges) if (r.start % 15 !== 0 || (r.end % 15 !== 0 && r.end !== 1439)) return `${label}: Times must be in 15-minute steps.`;
  for (const r of ranges) if (r.end <= r.start) return `${label}: End must be later than start.`;
  const s = [...ranges].sort((a, b) => a.start - b.start);
  for (let i = 1; i < s.length; i++)
    if (s[i].start < s[i - 1].end)
      return `${label}: ${fmt24(s[i - 1].start)}-${fmt24(s[i - 1].end)} and ${fmt24(s[i].start)}-${fmt24(s[i].end)} overlap.`;
  return null;
}

export function validateDate(date: string, existing: DateHours[], editing: boolean): string | null {
  if (!date) return 'Date: enter a date.';
  if (date < TODAY) return 'Past dates cannot be changed.';
  if (date > EDITABLE_UNTIL) return `Dates can be set up to 12 months ahead (until ${EDITABLE_UNTIL}).`;
  if (!editing && existing.some(d => d.date === date)) return `Hours already set for ${date}. Edit them instead.`;
  return null;
}

export const shortDate = (d: string) =>
  new Date(`${d}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
