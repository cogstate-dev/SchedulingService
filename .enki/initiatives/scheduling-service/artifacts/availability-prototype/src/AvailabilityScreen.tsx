import { useState } from 'react';
import {
  Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Select, Switch, Typography,
} from '@mui/material';
import { Add, AddCircleOutline, Close, ContentCopyOutlined, EventNoteOutlined, Repeat } from './icons';
import { c } from './theme';
import {
  DAY_LETTERS, DAY_NAMES, DateHours, EDITABLE_UNTIL, Range, TIMEZONE, TODAY, Week, fixtureDates, fixtureWeek, fmt,
  shortDate, optionsFor, validateDate, validateRanges,
} from './model';

/** What the fake "Calendly" does with the next save. `delayMs: Infinity` holds the save in progress forever. */
export interface SaveBehaviour { outcome: 'saved' | 'rejected' | 'failed'; delayMs: number }
export interface ScreenProps { save?: SaveBehaviour; initialWeek?: Week; initialDraft?: Week; initialDates?: DateHours[]; initialDialog?: 'add' | null; initialDialogDate?: string }

type Notice = { tone: 'error'; text: string } | { tone: 'ok'; text: string } | null;

const nextRange = (ranges: Range[]): Range => {
  const last = ranges[ranges.length - 1];
  if (!last) return { start: 540, end: 1020 };
  const start = Math.min(last.end + 60, 1380);
  return { start, end: Math.min(start + 60, 1439) };
};

function TimeSelect({ value, onChange, id, disabled }: { value: number; onChange: (v: number) => void; id: string; disabled?: boolean }) {
  return (
    <Select
      value={value}
      disabled={disabled}
      onChange={e => onChange(Number(e.target.value))}
      IconComponent={() => null}
      MenuProps={{ PaperProps: { sx: { maxHeight: 280, bgcolor: c.card } } }}
      sx={{
        width: 90, height: 44, bgcolor: c.chip, borderRadius: '8px',
        '& fieldset': { border: 'none' },
        '& .MuiSelect-select': { textAlign: 'center', p: '0 !important', lineHeight: '44px', fontSize: 14 },
      }}
    >
      {optionsFor(value).map(m => <MenuItem key={m} value={m}>{fmt(m)}</MenuItem>)}
    </Select>
  );
}

function RangeRow({ r, onChange, onRemove, id, disabled, children }: {
  r: Range; onChange: (r: Range) => void; onRemove: () => void; id: string; disabled?: boolean; children?: React.ReactNode;
}) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: '14px', minHeight: 44 }}>
      <TimeSelect id={`${id}/start`} value={r.start} disabled={disabled} onChange={start => onChange({ ...r, start })} />
      <Box sx={{ width: 10, textAlign: 'center' }}>-</Box>
      <TimeSelect id={`${id}/end`} value={r.end} disabled={disabled} onChange={end => onChange({ ...r, end })} />
      <Close role="button" aria-label="Remove range"
        onClick={disabled ? undefined : onRemove} sx={{ fontSize: 16, cursor: disabled ? 'default' : 'pointer', color: c.text, ml: '4px' }} />
      {children}
    </Box>
  );
}

function Avatar({ letter }: { letter: string }) {
  return (
    <Box sx={{ width: 20, height: 20, borderRadius: '50%', bgcolor: c.avatar, color: c.avatarText, fontSize: 10, fontWeight: 700,
      display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{letter}</Box>
  );
}

function Banner({ notice }: { notice: Notice }) {
  if (!notice) return null;
  const err = notice.tone === 'error';
  return (
    <Box role={err ? 'alert' : 'status'}
      sx={{ bgcolor: err ? c.errorBg : '#1f3326', color: err ? c.error : '#7ee2a0', borderRadius: '6px', p: '10px 14px', mb: 2, fontSize: 13, maxWidth: 640 }}>
      {notice.text}
    </Box>
  );
}

function DateDialog({ initial, presetDate, existing, busy, onCancel, onSave }: {
  initial: DateHours | null; presetDate?: string; existing: DateHours[]; busy: boolean; onCancel: () => void; onSave: (d: DateHours, wasEdit: boolean) => void;
}) {
  const editing = initial !== null;
  const [date, setDate] = useState(initial?.date ?? presetDate ?? '');
  const [unavailable, setUnavailable] = useState(initial ? initial.ranges.length === 0 : false);
  const [ranges, setRanges] = useState<Range[]>(initial?.ranges.length ? initial.ranges : [{ start: 540, end: 1020 }]);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const eff = unavailable ? [] : ranges;
    const err = validateDate(date, existing, editing) ?? validateRanges(date || 'This date', eff);
    setError(err);
    if (!err) onSave({ date, ranges: eff }, editing);
  };

  return (
    <Dialog open onClose={busy ? undefined : onCancel} PaperProps={{ sx: { bgcolor: c.card, backgroundImage: 'none', minWidth: 460 } }}>
      <DialogTitle sx={{ fontSize: 15, fontWeight: 600 }}>{editing ? 'Edit hours' : 'Add hours'}</DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
          <Typography sx={{ color: c.muted, width: 50 }}>Date</Typography>
          <input type="date" value={date} disabled={editing || busy} min={TODAY} max={EDITABLE_UNTIL}
            onChange={e => setDate(e.target.value)}
            style={{ background: c.chip, color: c.text, border: 'none', borderRadius: 8, height: 44, padding: '0 12px', colorScheme: 'dark', font: 'inherit' }} />
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
          <Typography sx={{ color: c.muted, width: 50 }} />
          <Switch size="small" checked={unavailable} disabled={busy} onChange={e => { setUnavailable(e.target.checked); if (!e.target.checked && ranges.length === 0) setRanges([nextRange([])]); }} inputProps={{ 'aria-label': 'Unavailable' }} />
          <span>Unavailable all day</span>
        </Box>
        {!unavailable && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: '10px', pl: '66px' }}>
            {ranges.map((r, i) => (
              <RangeRow key={i} r={r} id={`dates/dialog/range-${i}`} disabled={busy}
                onChange={n => setRanges(ranges.map((x, j) => (j === i ? n : x)))}
                onRemove={() => setRanges(ranges.filter((_, j) => j !== i))}>
                {i === ranges.length - 1 && (
                  <AddCircleOutline role="button" aria-label="Add range"
                    onClick={() => setRanges([...ranges, nextRange(ranges)])} sx={{ fontSize: 18, cursor: 'pointer', color: c.muted }} />
                )}
              </RangeRow>
            ))}
            {ranges.length === 0 && (
              // Same empty-day row as the weekly editor, so a removed last range can always be added back.
              <Box sx={{ display: 'flex', alignItems: 'center', gap: '14px', color: c.muted }}>
                Unavailable
                <AddCircleOutline role="button" aria-label="Add range"
                  onClick={() => setRanges([nextRange([])])} sx={{ fontSize: 18, cursor: 'pointer' }} />
              </Box>
            )}
          </Box>
        )}
        {error && <Box role="alert" sx={{ color: c.error, mt: 2, fontSize: 13 }}>{error}</Box>}
      </DialogContent>
      <DialogActions sx={{ p: '8px 24px 20px' }}>
        <Button onClick={onCancel} disabled={busy} sx={{ color: c.text }}>Cancel</Button>
        <Button variant="outlined" onClick={submit} disabled={busy} sx={{ color: c.text, borderColor: c.muted }}>
          {busy ? <CircularProgress size={16} sx={{ mr: 1 }} /> : null}{busy ? 'Saving…' : 'Save'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export function AvailabilityScreen({
  save = { outcome: 'saved', delayMs: 800 }, initialWeek, initialDraft, initialDates, initialDialog = null, initialDialogDate,
}: ScreenProps) {
  const [savedWeek, setSavedWeek] = useState<Week>(initialWeek ?? fixtureWeek());
  const [draft, setDraft] = useState<Week>(initialDraft ?? initialWeek ?? fixtureWeek());
  const [dates, setDates] = useState<DateHours[]>(initialDates ?? fixtureDates());
  const [dayErrors, setDayErrors] = useState<Record<number, string>>({});
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<{ edit: DateHours | null } | null>(initialDialog === 'add' ? { edit: null } : null);

  const dirty = JSON.stringify(draft) !== JSON.stringify(savedWeek);

  /** One Change Attempt against the fake Calendly. Nothing is kept unless it is saved. */
  const attempt = (apply: () => void, revert: () => void, done?: () => void) => {
    setBusy(true);
    setNotice(null);
    if (!Number.isFinite(save.delayMs)) return; // "save in progress" story: never finishes
    window.setTimeout(() => {
      setBusy(false);
      if (save.outcome === 'saved') { apply(); setNotice({ tone: 'ok', text: 'Saved to Calendly.' }); done?.(); return; }
      revert();
      setNotice({
        tone: 'error',
        text: save.outcome === 'rejected'
          ? 'Calendly did not accept this change: the hours are not valid for your Calendly account. Nothing was saved.'
          : 'The change could not be saved. Nothing was changed. Try again.',
      });
      if (save.outcome === 'rejected' || save.outcome === 'failed') done?.();
    }, save.delayMs);
  };

  const saveWeek = () => {
    const errs: Record<number, string> = {};
    draft.forEach((r, i) => { const e = validateRanges(DAY_NAMES[i], r); if (e) errs[i] = e; });
    setDayErrors(errs);
    if (Object.keys(errs).length) return;
    attempt(() => setSavedWeek(draft), () => setDraft(savedWeek));
  };

  const setDay = (i: number, ranges: Range[]) => { setDraft(draft.map((d, j) => (j === i ? ranges : d))); setDayErrors({ ...dayErrors, [i]: '' }); };

  const saveDate = (d: DateHours, wasEdit: boolean) => {
    const next = (wasEdit ? dates.map(x => (x.date === d.date ? d : x)) : [...dates, d]).sort((a, b) => a.date.localeCompare(b.date));
    attempt(() => setDates(next), () => undefined, () => setDialog(null));
  };
  const removeDate = (date: string) => attempt(() => setDates(dates.filter(d => d.date !== date)), () => undefined);

  // Past overrides are read-only and not listed (spec section 4); the service refuses any change to them.
  const visible = dates.filter(d => d.date >= TODAY);
  const years = [...new Set(visible.map(d => d.date.slice(0, 4)))];

  return (
    <Box sx={{ bgcolor: c.page, color: c.text, minHeight: '100vh', p: '28px 24px' }}>
            <Banner notice={notice} />
      <Box sx={{ display: 'flex', gap: '80px', alignItems: 'flex-start' }}>
        {/* Weekly hours */}
        <Box sx={{ width: 420 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, fontWeight: 700, fontSize: 14 }}><Repeat sx={{ fontSize: 16 }} />Weekly hours</Box>
          <Typography sx={{ color: c.muted, fontSize: 11, mt: '2px', mb: '6px' }}>Set when you are typically available for meetings</Typography>
          <Typography sx={{ color: c.muted, fontSize: 11, mb: '20px' }}>Times are in your timezone: <b style={{ color: c.text }}>{TIMEZONE}</b></Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {draft.map((ranges, i) => (
              <Box key={i}>
                <Box sx={{ display: 'flex', gap: '14px', alignItems: 'flex-start' }}>
                  <Box sx={{ pt: ranges.length ? '12px' : 0, display: 'flex', alignItems: 'center', height: ranges.length ? 44 : 'auto' }}><Avatar letter={DAY_LETTERS[i]} /></Box>
                  {ranges.length === 0 ? (
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: '14px', color: c.muted }}>
                      Unavailable
                      <AddCircleOutline role="button" aria-label={`Add hours on ${DAY_NAMES[i]}`}
                        onClick={busy ? undefined : () => setDay(i, [nextRange([])])} sx={{ fontSize: 18, cursor: 'pointer' }} />
                    </Box>
                  ) : (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '8px', pt: '4px' }}>
                      {ranges.map((r, k) => (
                        <RangeRow key={k} r={r} id={`weekly/day-${DAY_NAMES[i].toLowerCase()}/range-${k}`} disabled={busy}
                          onChange={n => setDay(i, ranges.map((x, j) => (j === k ? n : x)))}
                          onRemove={() => setDay(i, ranges.filter((_, j) => j !== k))}>
                          {k === 0 && (
                            <>
                              <AddCircleOutline role="button" aria-label={`Add range on ${DAY_NAMES[i]}`}
                                onClick={busy ? undefined : () => setDay(i, [...ranges, nextRange(ranges)])} sx={{ fontSize: 18, cursor: 'pointer', color: c.muted }} />
                              {/* Out of scope (copy to days): shown only so the layout matches; no behaviour. */}
                              <ContentCopyOutlined aria-disabled="true" aria-label="Copy to days (not available)"
                                sx={{ fontSize: 16, color: c.muted, opacity: 0.4, cursor: 'not-allowed', pointerEvents: 'none' }} />
                            </>
                          )}
                        </RangeRow>
                      ))}
                    </Box>
                  )}
                </Box>
                {dayErrors[i] && <Box role="alert" sx={{ color: c.error, fontSize: 12, mt: '6px', ml: '34px' }}>{dayErrors[i]}</Box>}
              </Box>
            ))}
          </Box>
          {/* Not in the snapshot: needed because the whole week is saved at once (spec W4). Styled like the "+ Hours" button. */}
          {(dirty || busy) && (
            <Box sx={{ display: 'flex', gap: 1, mt: 3, ml: '34px' }}>
              <Button variant="outlined" onClick={saveWeek} disabled={busy} sx={{ color: c.text, borderColor: c.muted }}>
                {busy ? <CircularProgress size={14} sx={{ mr: 1, color: c.text }} /> : null}{busy ? 'Saving…' : 'Save'}
              </Button>
              <Button onClick={() => { setDraft(savedWeek); setDayErrors({}); }} disabled={busy} sx={{ color: c.muted }}>Cancel</Button>
            </Box>
          )}
        </Box>

        {/* Date-specific hours */}
        <Box sx={{ width: 264 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, fontWeight: 700, fontSize: 13 }}><EventNoteOutlined sx={{ fontSize: 16 }} />Date-specific hours</Box>
              <Typography sx={{ color: c.muted, fontSize: 13, mt: '4px' }}>Adjust hours for specific days</Typography>
            </Box>
            <Button variant="outlined" startIcon={<Add sx={{ fontSize: 14 }} />} disabled={busy} onClick={() => setDialog({ edit: null })}
              sx={{ color: c.text, borderColor: c.muted, fontSize: 12, py: '2px', px: '10px', minWidth: 0 }}>Hours</Button>
          </Box>
          {years.map(y => (
            <Box key={y} sx={{ mt: 2 }}>
              <Typography sx={{ fontSize: 11, fontWeight: 700, mb: 1 }}>{y}</Typography>
              {visible.filter(d => d.date.startsWith(y)).map(d => (
                <Box key={d.date} onClick={busy ? undefined : () => setDialog({ edit: d })}
                  sx={{ display: 'flex', alignItems: 'center', bgcolor: c.chip, borderRadius: '8px', p: '8px 14px', mb: 1, cursor: 'pointer', opacity: busy ? 0.6 : 1 }}>
                  <Box sx={{ fontWeight: 700, width: 70 }}>{shortDate(d.date)}</Box>
                  <Box sx={{ flex: 1, textAlign: 'right', pr: 2, color: d.ranges.length ? c.text : c.muted }}>
                    {d.ranges.length ? d.ranges.map(r => `${fmt(r.start)} – ${fmt(r.end)}`).join(', ') : 'Unavailable'}
                  </Box>
                  <Close role="button" aria-label={`Remove hours for ${d.date}`} sx={{ fontSize: 16 }}
                    onClick={e => { e.stopPropagation(); if (!busy) removeDate(d.date); }} />
                </Box>
              ))}
            </Box>
          ))}
          {visible.length === 0 && <Typography sx={{ color: c.muted, mt: 2, fontSize: 13 }}>No date-specific hours.</Typography>}
        </Box>
      </Box>
      {dialog && <DateDialog initial={dialog.edit} presetDate={initialDialogDate} existing={dates} busy={busy} onCancel={() => setDialog(null)} onSave={saveDate} />}
    </Box>
  );
}
