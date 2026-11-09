import type { ReactNode } from 'react';
import { Button } from '@ds/primitives/Button';
import { Icon } from '@ds/primitives';
import type { IconName } from '@ds/primitives';
import { Card, ItemIcon } from '@ds/composite';
import { Typography } from '@ds/primitives/Typography/Typography';
import { Container, Section } from '@ds/layout';
import styles from './SystemMessage.module.css';

export type SystemMessageTone = 'success' | 'info' | 'warning' | 'error';

const TONE_ICON: Record<SystemMessageTone, IconName> = {
  success: 'task-done-01',
  info: 'information-circle',
  warning: 'alert-02',
  error: 'alert-diamond',
};

/**
 * Expert Hub system-message page composition — the shared body for the simple
 * chrome pages (unauthorized, not-found, coming-soon). An application-level
 * composition of approved Design System components only (Section, Container,
 * Card, ItemIcon, Typography, Button); it introduces no Design System component.
 * Rendered inside a layout's `<main>`, so it owns the page's single `<h1>` and
 * nothing more.
 *
 * The `<h1>` carries `tabIndex={-1}` so a page can move focus to it after a
 * result (an activation, a submission); this component never focuses it.
 *
 * Redesign (`.v2-result`): a centred card led by a tinted icon in the message's
 * tone, the title, one paragraph and an actions row. The halo ring around the
 * icon waits for a design-system variant (redesign gap G8); the contained
 * `ItemIcon` stands in for it.
 */
export function SystemMessage({
  eyebrow,
  title,
  titleId,
  body,
  actionLabel,
  actionHref,
  code,
  showCode = false,
  tone,
  actions,
  children,
}: {
  readonly eyebrow?: string;
  readonly title: string;
  readonly titleId: string;
  /** One paragraph of text, or richer content (a link, a list) rendered as a block. */
  readonly body: ReactNode;
  readonly actionLabel?: string;
  readonly actionHref?: string;
  /**
   * The status this page stands for — `403`, `404` (FADS kit, EH-*-00).
   *
   * ⚠️ Optional, and the ERROR pages pass it. «قريبًا» is not a failure and
   * must not acquire a code or a warning icon just because it shares this
   * composition; a person told their feature is coming should not think
   * something broke.
   */
  readonly code?: string;
  /** Prints `code` as a large numeral above the title. Off in the redesign. */
  readonly showCode?: boolean;
  /** The icon and its tint. Defaults to `error` when a `code` is given. */
  readonly tone?: SystemMessageTone;
  /** Further buttons in the actions row, after the primary `actionHref`. */
  readonly actions?: ReactNode;
  readonly children?: ReactNode;
}) {
  const resolvedTone = tone ?? (code != null ? 'error' : undefined);
  const hasPrimary = actionHref != null && actionLabel != null;

  return (
    <Section aria-labelledby={titleId}>
      <Container size="prose">
        <Card effect="shadow" className={styles.card}>
          <div className={styles.stack} data-tone={resolvedTone}>
            {resolvedTone != null && (
              <ItemIcon
                contained
                className={styles.mark}
                icon={
                  <Icon
                    name={TONE_ICON[resolvedTone]}
                    size="featured"
                    tone={resolvedTone === 'info' ? 'information' : resolvedTone}
                    decorative
                  />
                }
              />
            )}
            {code != null && showCode && (
              /* Decorative: the title already says what happened, and a
                 screen reader announcing «٤٠٤» before it would be noise. */
              <Typography
                as="p"
                variant="display-xl"
                weight="bold"
                color="muted"
                aria-hidden="true"
              >
                {code}
              </Typography>
            )}
            {eyebrow != null && (
              <Typography variant="text-sm" weight="semibold" color="primary">
                {eyebrow}
              </Typography>
            )}
            <Typography
              as="h1"
              id={titleId}
              variant="display-md"
              weight="bold"
              tabIndex={-1}
              className={styles.title}
            >
              {title}
            </Typography>
            <Typography
              as={typeof body === 'string' ? 'p' : 'div'}
              variant="text-md"
              color="muted"
              className={styles.body}
            >
              {body}
            </Typography>
            {children}
            {(hasPrimary || actions != null) && (
              <div className={styles.actions}>
                {hasPrimary && (
                  <Button variant="primary" size="lg" href={actionHref}>
                    {actionLabel}
                  </Button>
                )}
                {actions}
              </div>
            )}
          </div>
        </Card>
      </Container>
    </Section>
  );
}
