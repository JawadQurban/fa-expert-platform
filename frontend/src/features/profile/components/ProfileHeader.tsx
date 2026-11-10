import { Rating } from '@ds/composite';
import { Avatar, Tag } from '@ds/primitives';
import type { Locale } from '@/types';
import type { ProfileContent } from '../profile.content';
import type { MyProfileDto } from '../profile.types';
import { PageHead } from '../../../shared/workspace/PageHead';
import styles from './ProfileHeader.module.css';
import { formatNumber } from '../../../shared/formatting';

/**
 * P-10 Profile Header — the redesign's brand page hero (`TR-Profile-v2`):
 * «ملفي الشخصي» as the eyebrow, the page's lead, and an identity strip —
 * avatar (photo via `avatarUrl`, else initials), classification, the read-only
 * SSO email and the calculated overall rating (`02D`, P-06) as a score pill,
 * or «لا يوجد تقييم بعد» when there is nothing to average.
 *
 * ⚠️ The `<h1>` stays the person's name, as it always was. The design sets
 * «ملفي الشخصي» as the heading and the name in the strip; the name is what
 * this page is about, and what every test and screen-reader user lands on, so
 * the page's title rides as the eyebrow instead.
 */
export function ProfileHeader({
  profile,
  content,
  locale,
}: {
  readonly profile: MyProfileDto;
  readonly content: ProfileContent;
  readonly locale: Locale;
}) {
  const formatScore = (value: number) =>
    formatNumber(value, locale, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });

  const rated = profile.ratings.state === 'calculated' && profile.ratings.overall != null;

  return (
    <PageHead
      tone="brand"
      titleId="eh-profile-title"
      eyebrow={content.title}
      title={profile.displayName}
      lead={content.subtitle}
      strip={
        <div className={styles.identity}>
          <Avatar
            name={profile.displayName}
            src={profile.avatarUrl ?? undefined}
            size="xl"
            border
            decorative
          />
          <dl className={styles.facts}>
            <div className={styles.fact}>
              <dt className={styles.term}>{content.header.classificationLabel}</dt>
              {/* See the note in `LockedFactsSection` — same rule, same reason. */}
              <dd className={styles.value}>
                {profile.classification == null
                  ? content.header.notAccredited
                  : content.classifications[profile.classification]}
              </dd>
            </div>
            <div className={styles.fact}>
              <dt className={styles.term}>{content.header.emailLabel}</dt>
              <dd className={styles.value}>
                <bdi>{profile.email}</bdi>
              </dd>
            </div>
          </dl>
          <span className={styles.score}>
            {rated && profile.ratings.overall != null ? (
              <>
                <Rating
                  value={profile.ratings.overall}
                  size="sm"
                  brand
                  label={content.header.ratingAria(profile.ratings.overall)}
                />
                <span className={styles.scoreValue}>{formatScore(profile.ratings.overall)}</span>
              </>
            ) : (
              <Tag variant="onColor" size="sm">
                {content.header.noRating}
              </Tag>
            )}
          </span>
        </div>
      }
    />
  );
}
