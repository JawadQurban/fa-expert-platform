import { Typography } from '@ds/primitives';
import type { IconName } from '@ds/primitives';
import { IconTile } from '../../../shared/workspace/IconTile';
import type { Locale } from '@/types';
import { SPECIALIZATION_DOMAIN_OPTIONS } from '../../../shared/content/specializationDomains';
import type { EngagementsContent } from '../engagements.content';
import type { RequestDetailsDto } from '../offer.types';
import styles from './PlanDetailsList.module.css';
import { dateFormatter, numberFormatter } from '../../../shared/formatting';

/**
 * **F1/AC-3** — the request detail the trainer is asked to accept. One
 * renderer, used by the offer, the confirmed engagement and J-21's detail page,
 * over the *same* `RequestDetailsDto` — so what was accepted and what is later
 * tracked cannot drift apart.
 *
 * A field the request does not carry is left out rather than shown blank: the
 * form behind it is per request type.
 */
export function PlanDetailsList({
  details,
  content,
  locale,
  columns = 4,
}: {
  readonly details: RequestDetailsDto | null;
  readonly content: EngagementsContent;
  readonly locale: Locale;
  /** The widest the facts grid goes (redesign `.v2-facts`); it narrows on small screens. */
  readonly columns?: DetailColumns;
}) {
  if (details == null) {
    return null;
  }
  const numbers = numberFormatter(locale);
  const dates = dateFormatter(locale, {
    dateStyle: 'medium',
  });
  const domain = SPECIALIZATION_DOMAIN_OPTIONS.find(
    (option) => option.value === details.specializationDomain
  );

  const rows: readonly DetailRow[] = [
    { term: content.fields.programName, value: details.programName, icon: 'presentation-01' },
    { term: content.fields.reference, value: details.reference, icon: 'note-01' },
    {
      term: content.fields.specialization,
      icon: 'search-list-01',
      value:
        domain == null
          ? details.specializationDomain
          : locale === 'en'
            ? domain.labelEn
            : domain.labelAr,
    },
    {
      term: content.fields.days,
      icon: 'task-daily-01',
      value: details.days == null ? null : numbers.format(details.days),
    },
    {
      term: content.fields.language,
      icon: 'discover-circle',
      value:
        details.language == null ? null : (content.languages[details.language] ?? details.language),
    },
    {
      term: content.fields.deliveryMode,
      icon: 'co-present',
      value:
        details.deliveryMechanism == null
          ? null
          : (content.deliveryModes[details.deliveryMechanism] ?? details.deliveryMechanism),
    },
    { term: content.fields.city, value: details.city, icon: 'home-05' },
    {
      term: content.fields.schedule,
      icon: 'task-daily-02',
      value:
        details.dateFrom == null || details.dateTo == null
          ? null
          : `${dates.format(new Date(details.dateFrom))} — ${dates.format(new Date(details.dateTo))}`,
    },
  ];

  return <DetailRows rows={rows} columns={columns} />;
}

export type DetailColumns = 1 | 2 | 3 | 4;

export interface DetailRow {
  readonly term: string;
  readonly value: string | null;
  /** Leads the fact with an icon tile — the facts-grid look (`.v2-facts`). */
  readonly icon?: IconName;
}

/**
 * The term/value grid itself, shared with the matching page's full request
 * details (UAT `BUG-040`) so both read the same. Empty values are left out.
 *
 * Rows that carry an `icon` render as the redesign's facts grid — each fact a
 * tinted tile led by an icon (`.v2-facts`). `columns` fixes the widest the
 * grid goes (`.v2-sdl.is-N`); without it the grid fills the width as before.
 */
export function DetailRows({
  rows,
  columns,
}: {
  readonly rows: readonly DetailRow[];
  readonly columns?: DetailColumns;
}) {
  const facts = rows.some((row) => row.icon != null);
  return (
    <dl className={styles.list} data-columns={columns} data-facts={facts || undefined}>
      {rows
        .filter((row) => row.value != null && row.value !== '')
        .map((row) => (
          <div key={row.term} className={styles.item}>
            {/* The icon sits inside the `dt`: a `dl` group may hold only
                `dt`/`dd`, so the tile cannot be a sibling of them. */}
            <dt className={styles.term}>
              {row.icon != null && <IconTile icon={row.icon} />}
              <span className={styles.termText}>{row.term}</span>
            </dt>
            <dd className={styles.value}>
              <Typography
                as="span"
                variant={facts ? 'text-sm' : 'text-md'}
                weight={facts ? 'semibold' : undefined}
              >
                <bdi>{row.value}</bdi>
              </Typography>
            </dd>
          </div>
        ))}
    </dl>
  );
}
