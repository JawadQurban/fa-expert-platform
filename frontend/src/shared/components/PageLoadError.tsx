import type { ReactNode } from 'react';
import { Card, ItemIcon } from '@ds/composite';
import { Button, Icon, Typography } from '@ds/primitives';
import type { IconName } from '@ds/primitives';
import { Container, Section } from '@ds/layout';
import styles from './PageLoadError.module.css';

/**
 * The whole page, when the record behind it could not be loaded — not found,
 * not yours, no session, or the transport failed.
 *
 * **Why this exists.** Every page had hand-rolled this block as
 * `<Section aria-label>` → `<Container>` → `<ErrorState>` → a way back. That
 * shape has no heading element in it at all: `ErrorState` composes `Alert`,
 * and `Alert` renders its title as text, not as a heading. So a reader
 * navigating by heading found **nothing** on these screens — not merely no
 * `<h1>`, but no headings whatsoever, with the region's `aria-label` the only
 * thing naming the page.
 *
 * So the title is a real `<h1>` here. The page says what it is; the body says
 * what went wrong, announced as an alert. The string is not printed twice.
 *
 * Redesign (`.v2-result` / `.v2-empty`): a centred card led by a tinted icon,
 * the title, the body and an actions row — retry first, then the way out.
 * `kind="notFound"` swaps the error tint for the neutral search glyph, as the
 * design draws a missing record. `inPage` renders the card alone, under a page
 * that keeps its own hero and tabs — the title is then an `<h2>`, because the
 * page already has its `<h1>`.
 *
 * ⚠️ The `<h1>` carries `tabIndex={-1}` so it *can* be focused, but this
 * component never focuses it. Pages own their focus effects, and those are
 * gated on a ready phase — moving focus from here would fight them.
 */

/** Shared by every page, and safe as a constant: only one page renders at a time. */
const TITLE_ID = 'eh-page-error-title';

const KIND_ICON: Record<NonNullable<PageLoadErrorProps['kind']>, IconName> = {
  error: 'alert-diamond',
  warning: 'alert-02',
  notFound: 'search-remove',
};

export interface PageLoadErrorProps {
  /** What the page is — becomes the `<h1>`. */
  readonly title: string;
  /** What went wrong, and what to do about it. */
  readonly body: ReactNode;
  /** Omitted for a denial: retrying a 403 produces the same 403. */
  readonly onRetry?: () => void;
  readonly retryLabel: string;
  /** A way out — typically a button back to the list this record came from. */
  readonly action?: ReactNode;
  /** `'prose'` narrows the column, as several of these pages already did. */
  readonly size?: 'prose';
  /** A DS `Breadcrumbs`, above the card. */
  readonly breadcrumbs?: ReactNode;
  /**
   * `notFound` draws a missing record rather than a failure; `warning` a
   * service that is unavailable for now rather than broken.
   */
  readonly kind?: 'error' | 'notFound' | 'warning';
  /** Render only the card, inside a page that keeps its own head. */
  readonly inPage?: boolean;
}

export function PageLoadError({
  title,
  body,
  onRetry,
  retryLabel,
  action,
  size,
  breadcrumbs,
  kind = 'error',
  inPage = false,
}: PageLoadErrorProps) {
  const card = (
    <Card effect="shadow" className={styles.card}>
      <div className={styles.stack} data-kind={kind}>
        <ItemIcon
          contained
          className={styles.mark}
          icon={
            <Icon
              name={KIND_ICON[kind]}
              size="featured"
              tone={kind === 'notFound' ? 'neutral' : kind}
              decorative
            />
          }
        />
        <Typography
          as={inPage ? 'h2' : 'h1'}
          id={TITLE_ID}
          variant="display-md"
          weight="bold"
          tabIndex={-1}
          className={styles.title}
        >
          {title}
        </Typography>
        <div role={kind === 'notFound' ? 'status' : 'alert'} className={styles.body}>
          {body}
        </div>
        {(onRetry != null || action != null) && (
          <div className={styles.actions}>
            {onRetry != null && (
              <Button variant="primary" onClick={onRetry}>
                {retryLabel}
              </Button>
            )}
            {action}
          </div>
        )}
      </div>
    </Card>
  );

  if (inPage) {
    return (
      <section aria-labelledby={TITLE_ID} className={styles.inPage}>
        {card}
      </section>
    );
  }

  return (
    <Section aria-labelledby={TITLE_ID}>
      <Container size={size}>
        <div className={styles.page}>
          {breadcrumbs}
          {card}
        </div>
      </Container>
    </Section>
  );
}
