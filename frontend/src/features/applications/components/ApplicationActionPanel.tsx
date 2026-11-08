import type { ReactNode } from 'react';
import type { IconName } from '@ds/primitives';
import { Typography } from '@ds/primitives';
import { IconTile } from '../../../shared/workspace/IconTile';
import type { IconTileTone } from '../../../shared/workspace/IconTile';
import type { ApplicationDetailContent } from '../applicationDetail.content';
import styles from './ApplicationActionPanel.module.css';

/**
 * P-21 Contextual Action Panel — **stage-driven, not audience-driven** (`04`
 * §6). It renders the resting states: no action is due from the applicant right
 * now, or the application has settled (not accepted, closed, a modification
 * asked for). The page owns which panel to show for the current stage.
 *
 * Redesign (`.v2-card.is-banner`): a full-width banner card — an icon tile,
 * the «الإجراء المطلوب» label, and the state itself as the `<h2>`. A `body`
 * (a reason, the applicant's own note) and `actions` follow under it.
 *
 * The two stages that *do* carry an action each own a component, because each
 * turned out to be a decision with several answers rather than a single button:
 * `InterviewPanel` (J-06 — choose a time, or ask for another) and
 * `AgreementDecisionPanel` (J-11 — e-sign, reject, or request a modification).
 * All carry the same `eh-action-heading` id, so focus management after an
 * action is identical whichever panel is on screen (`04` §13).
 */
export function ApplicationActionPanel({
  content,
  title,
  label,
  icon = 'information-circle',
  tone = 'info',
  body,
  actions,
  role,
}: {
  readonly content: ApplicationDetailContent;
  /** The state, as the heading. Defaults to «no action is due». */
  readonly title?: ReactNode;
  /** The small label above it. Defaults to «الإجراء المطلوب». */
  readonly label?: ReactNode;
  readonly icon?: IconName;
  /** `neutral` draws no tint — a closed application asks nothing more. */
  readonly tone?: Exclude<IconTileTone, 'onBrand'> | 'neutral';
  readonly body?: ReactNode;
  readonly actions?: ReactNode;
  /** `note` for settled state the applicant returns to. */
  readonly role?: 'note';
}) {
  return (
    <section
      className={styles.panel}
      data-tone={tone}
      aria-labelledby={role == null ? 'eh-action-heading' : undefined}
      role={role}
    >
      <div className={styles.banner}>
        <IconTile icon={icon} tone={tone === 'neutral' ? 'primary' : tone} />
        <div className={styles.text}>
          <span className={styles.label}>{label ?? content.action.heading}</span>
          <Typography
            as="h2"
            id="eh-action-heading"
            variant="text-lg"
            weight="bold"
            tabIndex={-1}
            className={styles.title}
          >
            {title ?? content.action.readOnly}
          </Typography>
          {body}
        </div>
        {actions != null && <div className={styles.actions}>{actions}</div>}
      </div>
    </section>
  );
}
