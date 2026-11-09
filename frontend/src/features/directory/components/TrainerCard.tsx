import { Card } from '@ds/composite';
import { Avatar, Icon, Link, Tag, Typography } from '@ds/primitives';
import type { Locale } from '@/types';
import { expertHubPaths } from '../../../app/router/paths';
import { formatNumber } from '../../../shared/formatting';
import { apiUrl } from '../../../shared/services/apiClient';
import type { DirectoryContent } from '../directory.content';
import type { PublicTrainerSummaryDto, TrainerClassification } from '../directory.types';
import styles from './TrainerCard.module.css';

/**
 * Classification tone (`TR-Directory-v2` `.v2-prank`, `P-395` reversing
 * `P-335` item 9): the expert rank reads green, the trainer ranks blue. The
 * label stays the text — the colour only repeats it, so it never carries the
 * meaning alone (WCAG 1.4.1).
 */
const CLASSIFICATION_TAG_VARIANT: Readonly<
  Record<TrainerClassification, 'success' | 'information'>
> = {
  expert: 'success',
  senior: 'information',
  certified: 'information',
};

/** The public classification as a DS `Tag` with its seal icon. */
export function ClassificationTag({
  classification,
  label,
  size = 'sm',
}: {
  readonly classification: TrainerClassification;
  readonly label: string;
  readonly size?: 'sm' | 'md';
}) {
  return (
    <Tag
      variant={CLASSIFICATION_TAG_VARIANT[classification]}
      size={size}
      rounded
      iconStart={<Icon name="seal" size="sm" tone="inherit" decorative />}
    >
      {label}
    </Tag>
  );
}

/**
 * One directory result card (EH-PUB-02 results grid, `TR-Directory-v2`).
 *
 * The card carries what `P-335` publishes: photo, name, field, programmes
 * delivered and classification. Classification is a coloured `Tag` in the
 * card's top row (`P-395` reverses `P-335` item 9) and city is no longer
 * public. No rating (`P-40`/`P-41`).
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
          <ClassificationTag
            classification={trainer.classification}
            label={content.classifications[trainer.classification]}
          />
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
