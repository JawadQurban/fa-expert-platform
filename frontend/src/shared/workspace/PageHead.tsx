import type { ReactNode } from 'react';
import { Typography } from '@ds/primitives';
import type { IconName } from '@ds/primitives';
import { IconTile } from './IconTile';
import styles from './PageHead.module.css';

/** One fact in a page head's strip — a label and its value, led by an icon. */
export interface PageHeadStat {
  readonly id: string;
  readonly icon: IconName;
  readonly label: ReactNode;
  readonly value: ReactNode;
  /** Marks a value that needs attention (an overdue count). */
  readonly attention?: boolean;
}

/**
 * The head of a page (Option B prototype `.ph`): the title, one line saying
 * what the page is for, the live count, and the page's own actions pinned to
 * the end and aligned to the bottom of the text.
 *
 * `tone="brand"` is the redesign's page hero (`.v2-hero.is-brand`): the same
 * content on the dark brand surface, with an optional eyebrow and a strip of
 * facts. `stats` with `statsLayout="status"` sit beside the title (the trainer
 * home's classification and rating); `statsLayout="kpi"` puts them under it as
 * a row of large figures (a console's counters). `strip` is free content under
 * the title row — a status line, a labelled `dl` — for what `stats` cannot say.
 *
 * The `<h1>` is the page's programmatic focus target (`tabIndex={-1}`), so its
 * id is required — every page focuses it on arrival.
 */
export function PageHead({
  titleId,
  title,
  lead,
  summary,
  actions,
  breadcrumbs,
  tone = 'plain',
  eyebrow,
  stats,
  statsLayout = 'status',
  strip,
}: {
  readonly titleId: string;
  readonly title: ReactNode;
  /** What the page is for — one sentence. */
  readonly lead?: ReactNode;
  /** The count line. Announced politely: it changes as filters change. */
  readonly summary?: ReactNode;
  readonly actions?: ReactNode;
  /** A DS `Breadcrumbs`, rendered above the title (above the hero when brand). */
  readonly breadcrumbs?: ReactNode;
  readonly tone?: 'plain' | 'brand';
  /** A short label above the title — the area the page belongs to. */
  readonly eyebrow?: ReactNode;
  readonly stats?: readonly PageHeadStat[];
  readonly statsLayout?: 'status' | 'kpi';
  readonly strip?: ReactNode;
}) {
  const statList = stats != null && stats.length > 0 && (
    <ul className={styles.stats} data-layout={statsLayout}>
      {stats.map((stat) => (
        <li key={stat.id} className={styles.stat} data-attention={stat.attention || undefined}>
          <IconTile icon={stat.icon} tone={tone === 'brand' ? 'onBrand' : 'primary'} />
          <span className={styles.statText}>
            {statsLayout === 'kpi' ? (
              <>
                <span className={styles.statValue}>{stat.value}</span>
                <span className={styles.statLabel}>{stat.label}</span>
              </>
            ) : (
              <>
                <span className={styles.statLabel}>{stat.label}</span>
                <span className={styles.statValue}>{stat.value}</span>
              </>
            )}
          </span>
        </li>
      ))}
    </ul>
  );

  const body = (
    <>
      <div className={styles.row}>
        <div className={styles.text}>
          {eyebrow != null && <span className={styles.eyebrow}>{eyebrow}</span>}
          <Typography
            as="h1"
            id={titleId}
            variant="display-lg"
            tabIndex={-1}
            className={styles.title}
          >
            {title}
          </Typography>
          {lead != null && (
            <Typography as="p" variant="text-sm" color="muted" className={styles.lead}>
              {lead}
            </Typography>
          )}
          {summary != null && (
            <Typography
              as="p"
              variant="text-sm"
              weight="semibold"
              role="status"
              className={styles.summary}
            >
              {summary}
            </Typography>
          )}
        </div>
        {statsLayout === 'status' && statList}
        {actions != null && <div className={styles.actions}>{actions}</div>}
      </div>
      {statsLayout === 'kpi' && statList}
      {strip != null && <div className={styles.strip}>{strip}</div>}
    </>
  );

  if (tone === 'brand') {
    return (
      <div className={styles.head}>
        {breadcrumbs}
        <div className={styles.hero}>{body}</div>
      </div>
    );
  }

  return (
    <div className={styles.head}>
      {breadcrumbs}
      {body}
    </div>
  );
}
