import { Card } from '@ds/composite';
import { Avatar, Icon, Link, Tag, Typography } from '@ds/primitives';
import type { Locale } from '@/types';
import { expertHubPaths } from '../../../app/router/paths';
import { formatNumber } from '../../../shared/formatting';
import { apiUrl } from '../../../shared/services/apiClient';
import type { DirectoryContent } from '../directory.content';
import type { PublicTrainerSummaryDto } from '../directory.types';
import styles from './TrainerCard.module.css';

/**
 * One directory result card (EH-PUB-02 results grid, `TR-Directory-v2`).
 *
 * The card carries what `P-335` publishes: photo, name, field, programmes
 * delivered and classification. Classification is plain text in the card's
 * top row — the «معتمد» badge (a `Tag`) was removed by the same ruling, so the
 * redesign's coloured rank pill is not used — and city is no longer public.
 * No rating (`P-40`/`P-41`).
 *
 * The name is the discernible link to the public profile (`05` EH-PUB-02 §18);
 * the footer's «عرض الملف التعريفي» link carries the trainer's name as its
 * accessible name (WCAG 2.4.4). The redesign's whole-card link is not used —
 * the card highlights on hover and focus instead.
 */
export function TrainerCard({
  trainer,
  content,
  locale,
}: {
  readonly trainer: PublicTrainerSummaryDto;
  readonly content: DirectoryContent;
  readonly locale: Locale;
}) {
  return (
    <Card effect="stroke" className={styles.card}>
      <div className={styles.main}>
        <div className={styles.top}>
          <Avatar
            name={trainer.name}
            src={trainer.photoUrl == null ? undefined : apiUrl(trainer.photoUrl)}
            size="xl"
            border
            decorative
          />
          {/* The label reads as its own credential («خبير معتمد»), so the
              old «التصنيف» term label is dropped with the facts list. */}
          <span className={styles.classification}>
            {content.classifications[trainer.classification]}
          </span>
        </div>

        <Typography as="h2" variant="text-lg" weight="bold" className={styles.name}>
          <Link href={expertHubPaths.directoryProfile(trainer.id)} className={styles.nameLink}>
            {trainer.name}
          </Link>
        </Typography>

        <ul className={styles.specialties} aria-label={content.card.specialtiesLabel}>
          {trainer.specialties.map((specialty) => (
            <li key={specialty}>
              <Tag variant="neutral" size="sm">
                {content.specialties[specialty] ?? specialty}
              </Tag>
            </li>
          ))}
        </ul>
      </div>

      <div className={styles.foot}>
        <span className={styles.programs}>
          <Icon name="presentation-01" size="sm" tone="inherit" decorative />
          {content.card.programsCount(formatNumber(trainer.programsDelivered, locale))}
        </span>
        <Link
          href={expertHubPaths.directoryProfile(trainer.id)}
          aria-label={content.card.viewProfile(trainer.name)}
          className={styles.go}
        >
          {content.card.viewProfileShort}
        </Link>
      </div>
    </Card>
  );
}
