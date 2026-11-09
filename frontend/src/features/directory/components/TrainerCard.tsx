import { useId } from 'react';
import { Card } from '@ds/composite';
import { Avatar, Icon, Tag, Typography } from '@ds/primitives';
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
 * The whole card is one link to the public profile (`.v2-pcard`, `P-395`):
 * a DS `Card` rendered as `<a>`, with no interactive content nested inside.
 * Its accessible name is the trainer's name followed by the visible
 * «عرض الملف التعريفي» cue (`aria-labelledby`), so every card's name is
 * distinct (`05` EH-PUB-02 §18, WCAG 2.4.4) and contains its visible label
 * (WCAG 2.5.3).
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
  const id = useId();
  const nameId = `${id}-name`;
  const cueId = `${id}-cue`;
  // The DS Card is polymorphic through `as`; its props are typed for the
  // default element, so the anchor's own attributes travel in one object.
  const anchor = {
    href: expertHubPaths.directoryProfile(trainer.id),
    'aria-labelledby': `${nameId} ${cueId}`,
  };
  return (
    <Card as="a" effect="stroke" className={styles.card} {...anchor}>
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

        <Typography as="h2" id={nameId} variant="text-lg" weight="bold" className={styles.name}>
          {trainer.name}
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
        {/* The visible cue — part of the card link's name, not a second link. */}
        <span id={cueId} className={styles.go}>
          {content.card.viewProfileShort}
        </span>
      </div>
    </Card>
  );
}
