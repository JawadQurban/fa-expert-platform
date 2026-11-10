import { DatePicker } from '@ds/composite';
import { Button, Icon, TextInput, Typography } from '@ds/primitives';
import type { Locale } from '@/types';
import { isSlotTooSoon } from '../interview.types';
import styles from './InterviewSlotsField.module.css';

/**
 * Proposed interview slots — the shared editor for **both** places the platform
 * proposes times: the screening decision (J-05/F5/AC-3, slots sent together with
 * the committee) and a staff-triggered reschedule (J-06/F4/AC-3+AC-4, where new
 * slots restart the same selection flow).
 *
 * Built once here in the interview domain because a "proposed interview slot" is
 * an interview concept that screening borrows, not the other way round. Copy is
 * injected by the caller so each journey keeps its own wording.
 *
 * A slot is a moment, not a day: P-395 (SR-Int-Reschedule-v2) shows the day as
 * the DS `DatePicker` and the time as a DS time field beside it. The value is
 * unchanged — the same local wall-clock `YYYY-MM-DDTHH:mm` the old
 * `datetime-local` input produced — so `slotInputToInstant` and the API see
 * exactly what they saw before. The day is read and written from local date
 * parts, never through `toISOString` (which would shift local midnight).
 */
export interface InterviewSlotsFieldCopy {
  readonly heading: string;
  readonly hint: string;
  readonly slotLabel: (index: number) => string;
  readonly add: string;
  readonly remove: string;
  /** BUG-056 — shown under a slot that starts less than an hour from now. */
  readonly tooSoon: string;
  /** Appended to `slotLabel` to name the day and the time fields. */
  readonly dateLabel: string;
  readonly timeLabel: string;
  /** Under the empty half of a slot whose other half is set. */
  readonly incomplete: string;
  /** The DS DatePicker's control labels. */
  readonly datePicker: {
    readonly placeholder: string;
    readonly todayLabel: string;
    readonly previousMonthLabel: string;
    readonly nextMonthLabel: string;
    readonly yearDropdownLabel: string;
  };
}

/** `YYYY-MM-DDTHH:mm` → its day and time parts; either may be empty while being filled. */
function splitSlot(value: string): { readonly date: string; readonly time: string } {
  const [date = '', time = ''] = value.split('T');
  return { date, time: time.slice(0, 5) };
}

/** Joins the parts back into the `datetime-local` shape; blank when both are. */
function joinSlot(date: string, time: string): string {
  return date === '' && time === '' ? '' : `${date}T${time}`;
}

/** `YYYY-MM-DD` as a LOCAL calendar day for the DatePicker. */
function dayToDate(day: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  return match == null ? null : new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/** The picked day from its LOCAL parts — never `toISOString`, which shifts local midnight. */
function dateToDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * ⚠️ **The value this control produces is not an instant.** `2020-01-01T09:00`
 * carries no timezone, so sending it as-is made the server store 09:00 UTC for
 * a person who meant 09:00 in Riyadh — and the applicant was then shown 12:00
 * (`D-03`). Convert before sending: `new Date(local)` parses as local time, so
 * `toISOString()` is the instant that person actually meant.
 */
export function slotInputToInstant(localValue: string): string {
  const parsed = new Date(localValue);
  return Number.isNaN(parsed.getTime()) ? localValue : parsed.toISOString();
}

export function InterviewSlotsField({
  slots,
  copy,
  idPrefix,
  locale,
  onChange,
}: {
  readonly slots: readonly string[];
  readonly copy: InterviewSlotsFieldCopy;
  readonly locale: Locale;
  /** Distinguishes multiple instances on one page (e.g. one per service). */
  readonly idPrefix: string;
  readonly onChange: (slots: readonly string[]) => void;
}) {
  const updateSlot = (index: number, value: string) => {
    onChange(slots.map((slot, slotIndex) => (slotIndex === index ? value : slot)));
  };

  return (
    <div className={styles.wrapper}>
      <Typography as="h4" variant="text-md" weight="bold">
        {copy.heading}
      </Typography>
      <Typography as="p" variant="text-sm" color="muted">
        {copy.hint}
      </Typography>

      {slots.map((slot, index) => (
        <div key={`${idPrefix}-slot-${index}`} className={styles.row}>
          {(() => {
            const { date, time } = splitSlot(slot);
            const label = copy.slotLabel(index + 1);
            return (
              <>
                {/* D-04 + BUG-056 — no slot inside the next hour. The message is
                    a convenience; the server refuses it too (`slot-too-soon`). */}
                <DatePicker
                  label={`${label} — ${copy.dateLabel}`}
                  value={dayToDate(date)}
                  onChange={(picked) => updateSlot(index, joinSlot(dateToDay(picked), time))}
                  locale={locale}
                  // The value is a Gregorian day; the Arabic default would show Hijri.
                  calendar="gregorian"
                  requiredField
                  errorText={
                    isSlotTooSoon(slot)
                      ? copy.tooSoon
                      : date === '' && time !== ''
                        ? copy.incomplete
                        : undefined
                  }
                  placeholder={copy.datePicker.placeholder}
                  todayLabel={copy.datePicker.todayLabel}
                  previousMonthLabel={copy.datePicker.previousMonthLabel}
                  nextMonthLabel={copy.datePicker.nextMonthLabel}
                  yearDropdownLabel={copy.datePicker.yearDropdownLabel}
                  className={styles.field}
                />
                <TextInput
                  type="time"
                  label={`${label} — ${copy.timeLabel}`}
                  value={time}
                  onChange={(event) => updateSlot(index, joinSlot(date, event.target.value))}
                  requiredField
                  errorText={time === '' && date !== '' ? copy.incomplete : undefined}
                  fieldClassName={styles.time}
                />
              </>
            );
          })()}
          <Button
            variant="tertiary"
            size="sm"
            onClick={() => onChange(slots.filter((_slot, slotIndex) => slotIndex !== index))}
          >
            {copy.remove}
          </Button>
        </div>
      ))}

      <Button
        variant="secondary"
        size="sm"
        onClick={() => onChange([...slots, ''])}
        iconStart={<Icon name="add-circle" size="sm" decorative />}
      >
        {copy.add}
      </Button>
    </div>
  );
}
