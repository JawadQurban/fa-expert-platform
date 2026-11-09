import { useState } from 'react';
import { Alert, Modal } from '@ds/composite';
import { Button, Textarea, Typography, Icon } from '@ds/primitives';
import type { Locale } from '@/types';
import type { InterviewsContent } from '../interviews.content';
import { rescheduleIssue } from '../interview.types';
import type { RescheduleInput } from '../interview.types';
import { InterviewSlotsField, slotInputToInstant } from './InterviewSlotsField';
import styles from './RescheduleDialog.module.css';

/**
 * J-06/F4/AC-3+AC-4 — the **staff-side** reschedule. Either party can trigger a
 * reschedule; this is the Internal Dashboard half. New slots are proposed and
 * the applicant's selection-and-confirmation flow (F1) repeats from the start.
 *
 * The dialog states AC-6 explicitly — the same interview ticket number is kept,
 * a reschedule never issues a new one — because that is exactly the assumption
 * staff would otherwise have to guess at.
 *
 * Reuses the shared `InterviewSlotsField` so proposed slots are entered
 * identically here and at screening (J-05/F5).
 */
export function RescheduleDialog({
  open,
  content,
  locale,
  submitting,
  serverError = null,
  onClose,
  onSubmit,
}: {
  readonly open: boolean;
  readonly content: InterviewsContent;
  readonly locale: Locale;
  readonly submitting: boolean;
  /** The server's refusal, already worded — e.g. BUG-056's `slot-too-soon`
   *  when the hour ran out while the dialog was open. */
  readonly serverError?: string | null;
  readonly onClose: () => void;
  readonly onSubmit: (input: RescheduleInput) => void;
}) {
  const copy = content.rescheduleDialog;
  const [slots, setSlots] = useState<readonly string[]>(['']);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = () => {
    const input: RescheduleInput = {
      // RUN-021 — a slot is local wall-clock time with no zone; send the
      // instant the person meant, as screening already does (`D-03`).
      slots: slots.filter((slot) => slot.trim() !== '').map(slotInputToInstant),
      note,
    };
    // BUG-056 — empty, or inside the next hour: said here, before sending.
    const issue = rescheduleIssue(input);
    if (issue != null) {
      setError(issue === 'slot-too-soon' ? copy.slotTooSoon : copy.slotRequired);
      return;
    }
    setError(null);
    onSubmit(input);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={copy.title}
      dismissLabel={copy.cancel}
      footer={
        <>
          <Button variant="primary" size="md" onClick={handleConfirm} disabled={submitting}>
            {copy.confirm}
          </Button>
          <Button variant="tertiary" size="md" onClick={onClose}>
            {copy.cancel}
          </Button>
        </>
      }
    >
      <Typography as="p" variant="text-md">
        {copy.body}
      </Typography>

      <div className={styles.field}>
        <InterviewSlotsField
          slots={slots}
          idPrefix="reschedule"
          locale={locale}
          copy={{
            heading: copy.slotsHeading,
            hint: copy.slotsHint,
            slotLabel: copy.slotLabel,
            add: copy.addSlot,
            remove: copy.removeSlot,
            tooSoon: copy.slotTooSoon,
            dateLabel: copy.slotDateLabel,
            timeLabel: copy.slotTimeLabel,
            incomplete: copy.slotIncomplete,
            datePicker: content.datePicker,
          }}
          onChange={(next) => {
            setSlots(next);
            setError(null);
          }}
        />
      </div>

      <div className={styles.field}>
        <Textarea
          label={copy.noteLabel}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={2}
        />
      </div>

      {(error ?? serverError) != null && (
        <div className={styles.field}>
          <Alert tone="error" role="alert">
            {error ?? serverError}
          </Alert>
        </div>
      )}

      {/* AC-6 — the ticket number survives the reschedule. */}
      <p className={styles.note}>
        <Icon name="information-circle" size="sm" tone="information" decorative />
        <Typography as="span" variant="text-sm" color="muted">
          {copy.ticketRetained}
        </Typography>
      </p>
    </Modal>
  );
}
