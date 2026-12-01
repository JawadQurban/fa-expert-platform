import {
  Checkbox,
  NumberInput,
  Select,
  Tag,
  TextInput,
  Textarea,
  Typography,
} from '@ds/primitives';
import { DatePicker } from '@ds/composite';
import type { Locale } from '@/types';
import type { ApplicationService } from '../application.types';
import type { ApplicationFieldSchema, ApplicationFieldValue } from '../applicationForm.types';
import {
  fieldHelp,
  fieldLabel,
  isFieldRequired,
  multiSelectValue,
  requiringServices,
  toggleChoice,
} from '../applicationValidation';
import type { NewApplicationContent } from '../newApplication.content';
import { isSearchableSelect } from '../applicationFormLayout';
import { MultiSelectDropdown } from './MultiSelectDropdown';
import styles from './DynamicFieldRenderer.module.css';

/** `date` fields store `YYYY-MM-DD`; the DatePicker works in `Date` objects. */
function parseIsoDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match == null) {
    return null;
  }
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/**
 * A schema date bound (`validation.minDate`/`maxDate`) as the picker's `Date`.
 * `'today'` is resolved at render, the same rule `dateBoundError` applies.
 */
function resolveDateBound(bound: string | undefined): Date | null {
  if (bound == null) {
    return null;
  }
  return bound === 'today' ? new Date() : parseIsoDate(bound);
}

function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * Renders ONE schema-driven field with the approved input for its type.
 * Everything — label, help, required state (`BR-0104` union), options,
 * read-only/ownership behavior — comes from the schema; the renderer holds no
 * business copy. When a field is required by only *some* of the selected
 * services, an information `Tag` above the field says which (`BR-0104` "why
 * required"; redesign `J-Training` — it is no longer folded into the helper).
 *
 * Each field is wrapped in a stable `eh-field-{id}` container the error
 * summary targets for focus.
 */
export function DynamicFieldRenderer({
  field,
  domId,
  value,
  error,
  services,
  locale,
  content,
  onChange,
  onBlur,
  values,
}: {
  readonly field: ApplicationFieldSchema;
  /**
   * The wrapper's DOM id, which the error summary focuses. Defaults to
   * `eh-field-{id}`; a repeatable entry passes `eh-field-{entryId}::{id}` so
   * the same field in two entries stays two targets.
   */
  readonly domId?: string;
  readonly value: ApplicationFieldValue | undefined;
  readonly error: string | undefined;
  readonly services: readonly ApplicationService[];
  readonly locale: Locale;
  readonly content: NewApplicationContent;
  readonly onChange: (fieldId: string, value: ApplicationFieldValue) => void;
  /**
   * Typed text is judged when the applicant leaves it (J-01/F1 AC-6) — a
   * pick, a date or a tick is judged on change by the page instead.
   */
  readonly onBlur?: (fieldId: string) => void;
  /** The values this field sits among (its entry's, or the form's) — for `requiredWhen`. */
  readonly values?: Readonly<Record<string, ApplicationFieldValue>>;
}) {
  const required = isFieldRequired(field, services, values);
  const help = fieldHelp(field, locale);

  // Explain *why* the field is required when it isn't required by every
  // selected service (`BR-0104`).
  const requiredBy = requiringServices(field, services);
  const becauseHint =
    required && requiredBy.length > 0 && requiredBy.length < services.length
      ? content.serviceStep.requiredBecause(
          requiredBy.map((service) => content.services[service]).join(locale === 'ar' ? '، ' : ', ')
        )
      : undefined;
  const helperText = help || undefined;

  const label = fieldLabel(field, locale);
  const textValue = typeof value === 'string' ? value : '';
  const wrapperId = domId ?? `eh-field-${field.id}`;

  const inner = () => {
    switch (field.type) {
      case 'textarea':
        return (
          <Textarea
            label={label}
            value={textValue}
            onChange={(event) => onChange(field.id, event.target.value)}
            onBlur={() => onBlur?.(field.id)}
            requiredField={required}
            helperText={helperText}
            errorText={error}
            readOnly={field.readOnly}
            maxLength={field.validation?.maxLength}
            showCharacterCount={field.validation?.maxLength != null}
          />
        );
      case 'select':
        return (
          <Select
            label={label}
            options={(field.options ?? []).map((option) => ({
              value: option.value,
              label: locale === 'en' ? option.labelEn : option.labelAr,
            }))}
            value={textValue === '' ? undefined : textValue}
            onValueChange={(next) => onChange(field.id, next)}
            // BUG-067 — a long list is searched by typing, not scrolled.
            searchable={isSearchableSelect(field)}
            noOptionsText={content.multiSelect.noOptions}
            requiredField={required}
            helperText={helperText}
            errorText={error}
            readOnly={field.readOnly}
          />
        );
      case 'checkbox':
        return (
          <Checkbox
            label={label}
            checked={value === true}
            onChange={(event) => onChange(field.id, event.target.checked)}
            description={helperText}
            errorText={error}
            disabled={field.readOnly}
          />
        );
      case 'number':
        return (
          <NumberInput
            label={label}
            value={
              textValue === '' || Number.isNaN(Number(textValue)) ? undefined : Number(textValue)
            }
            onValueChange={(next) => onChange(field.id, next == null ? '' : String(next))}
            onBlur={() => onBlur?.(field.id)}
            min={field.validation?.min}
            max={field.validation?.max}
            requiredField={required}
            helperText={helperText}
            errorText={error}
            readOnly={field.readOnly}
            incrementLabel={content.numberInput.incrementLabel}
            decrementLabel={content.numberInput.decrementLabel}
          />
        );
      case 'date': {
        const parsed = textValue === '' ? null : parseIsoDate(textValue);
        return (
          <DatePicker
            label={label}
            value={parsed}
            onChange={(date) => onChange(field.id, toIsoDate(date))}
            locale={locale}
            // RUN-038 / BUG-003 — the form stores Gregorian ISO dates, and the
            // Arabic default (Hijri) offered birth years only around the
            // visible Hijri year. Gregorian is what the value is.
            calendar="gregorian"
            // BUG-063 — the field's own bounds bound the year list, so a
            // past-only date («تاريخ الحصول على المؤهل») offers no future year.
            minDate={resolveDateBound(field.validation?.minDate)}
            maxDate={resolveDateBound(field.validation?.maxDate)}
            requiredField={required}
            helperText={helperText}
            errorText={error}
            disabled={field.readOnly}
            placeholder={content.datePicker.placeholder}
            todayLabel={content.datePicker.todayLabel}
            previousMonthLabel={content.datePicker.previousMonthLabel}
            nextMonthLabel={content.datePicker.nextMonthLabel}
            yearDropdownLabel={content.datePicker.yearDropdownLabel}
          />
        );
      }
      case 'multi-select': {
        // «اختر كل ما ينطبق» — a fieldset of approved Checkboxes, mirroring
        // the ServiceSelection group pattern. The stored value is the array
        // of selected option values.
        // BUG-069 — an answer from when the field was single-choice reads as a list.
        const selected = multiSelectValue(field, value);
        if (field.display === 'dropdown') {
          // A list too long for checkboxes — the Kingdom's cities, the
          // Academy's programmes (BUG-004/BUG-005).
          return (
            <MultiSelectDropdown
              field={field}
              label={label}
              selected={selected}
              required={required}
              helperText={helperText}
              error={error}
              locale={locale}
              content={content}
              onChange={(next) => onChange(field.id, next)}
            />
          );
        }
        // BUG-069 — an `exclusive` option («جميع الفترات المذكورة») is the whole answer.
        const toggle = (optionValue: string) =>
          onChange(field.id, toggleChoice(field, selected, optionValue));
        const errorId = error != null ? `${wrapperId}-error` : undefined;
        return (
          <fieldset className={styles.group} aria-describedby={errorId}>
            <legend className={styles.legend}>
              {label}
              {required ? ' *' : ''}
            </legend>
            {helperText != null && (
              <Typography as="p" variant="text-sm" color="muted">
                {helperText}
              </Typography>
            )}
            {error != null && (
              <Typography as="p" id={errorId} variant="text-sm" role="alert">
                {error}
              </Typography>
            )}
            <div className={styles.options}>
              {/* A wrapping grid of bordered options; toggle chips wait for a
                  design-system variant (redesign gap G5). */}
              {(field.options ?? []).map((option) => (
                <Checkbox
                  key={option.value}
                  className={styles.option}
                  label={locale === 'en' ? option.labelEn : option.labelAr}
                  checked={selected.includes(option.value)}
                  onChange={() => toggle(option.value)}
                  disabled={field.readOnly}
                />
              ))}
            </div>
          </fieldset>
        );
      }
      default:
        return (
          <TextInput
            label={label}
            value={textValue}
            onChange={(event) => onChange(field.id, event.target.value)}
            onBlur={() => onBlur?.(field.id)}
            requiredField={required}
            helperText={helperText}
            errorText={error}
            readOnly={field.readOnly}
          />
        );
    }
  };

  return (
    <div id={wrapperId} className={styles.field}>
      {becauseHint != null && (
        <span className={styles.need}>
          <Tag variant="information" size="sm">
            {becauseHint}
          </Tag>
        </span>
      )}
      {inner()}
    </div>
  );
}
