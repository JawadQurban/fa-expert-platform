import { Alert } from '@ds/composite';
import { Checkbox, Icon, Typography } from '@ds/primitives';
import type { IconName } from '@ds/primitives';
import type { ApplicationService } from '../application.types';
import type { ApplicationFormSchemaDto } from '../applicationForm.types';
import type { NewApplicationContent } from '../newApplication.content';
import { IconTile } from '../../../shared/workspace/IconTile';
import styles from './ServiceSelection.module.css';

/** A glyph per service tile — decorative; the checkbox label names the service. */
const SERVICE_ICON: Record<ApplicationService, IconName> = {
  trainer: 'presentation-podium',
  consultant: 'co-present',
  'content-developer': 'note-edit',
  'question-writer': 'task-edit-01',
  speaker: 'presentation-01',
};

/**
 * EH-TP-05 step 1 — multi-select of the **4 contractual services** rendered
 * from the schema's `selectableServices` catalogue. Speaker is intentionally
 * absent (`BR-0113`: internal-only simplified record, never public
 * self-service) — the note below the group explains that to applicants.
 *
 * A `fieldset`/`legend` group of approved `Checkbox`es; the group-level
 * "select at least one" error is announced via `role="alert"` and referenced
 * from the error summary.
 */
export function ServiceSelection({
  schema,
  selected,
  onToggle,
  content,
  error,
  describedBy,
}: {
  readonly schema: ApplicationFormSchemaDto;
  readonly selected: readonly ApplicationService[];
  readonly onToggle: (service: ApplicationService) => void;
  readonly content: NewApplicationContent;
  readonly error: string | null;
  /** The step header's hint, which says what this group is for. */
  readonly describedBy?: string;
}) {
  const describedByIds =
    [describedBy, error != null ? 'eh-services-error' : undefined].filter(Boolean).join(' ') ||
    undefined;

  return (
    <fieldset
      id="eh-field-services"
      className={styles.group}
      data-invalid={error != null || undefined}
      aria-describedby={describedByIds}
    >
      <legend className={styles.legend}>{content.serviceStep.legend}</legend>
      {/*
        Cards rather than a plain checkbox list (FADS Expert Hub kit, EH-TP-05;
        redesign `.v2-svc-opt`): an icon tile over the checkbox. Choosing what
        to apply for is the decision the whole form hangs on, and a stack of
        small checkboxes gives it the weight of a preferences panel.

        ⚠️ The card is a plain container, NOT a label and NOT clickable. Two
        reasons. `Checkbox` renders its own `<label>`, so wrapping it in another
        one nests labels — invalid HTML that double-fires the toggle in some
        browsers. And the kit makes the card itself clickable *as well as* the
        checkbox inside it, which is the same fault by a different route: two
        activation targets for one choice. The checkbox and its own label stay
        the only control, and the fieldset keeps its legend.

        ⚠️ No per-service description. The kit writes one for each — «استشارات
        تخصصية للقطاع المالي» and so on — and we do not have them: `content
        .services` carries labels only. Inventing a sentence that defines what a
        government service covers is a claim about its scope, not a styling
        choice.
      */}
      <div className={styles.options}>
        {schema.selectableServices.map((service) => (
          <div
            key={service}
            className={styles.option}
            data-selected={selected.includes(service) || undefined}
          >
            <IconTile icon={SERVICE_ICON[service]} size="lg" />
            <Checkbox
              label={content.services[service]}
              checked={selected.includes(service)}
              onChange={() => onToggle(service)}
            />
          </div>
        ))}
      </div>
      {/* The group's error sits under the grid it is about (J-Services-Error). */}
      {error != null && (
        <Typography
          as="p"
          id="eh-services-error"
          variant="text-sm"
          role="alert"
          className={styles.error}
        >
          <Icon name="alert-circle" size="sm" tone="inherit" decorative />
          <span>{error}</span>
        </Typography>
      )}
      {/* `BR-0113` — documented Speaker exclusion. */}
      <Alert tone="info" role="note">
        {content.serviceStep.speakerNote}
      </Alert>
    </fieldset>
  );
}
