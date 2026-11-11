import { ItemIcon } from '@ds/composite';
import { Icon, Typography } from '@ds/primitives';
import type { EngagementsContent } from '../engagements.content';
import styles from './ProspectusFile.module.css';

/**
 * UAT `BUG-079` — «وصف الطلب»: a private programme or a workshop may be
 * described in writing instead of a prospectus. The trainer reads it where the
 * prospectus would be, in the same row shape, on the offer and the engagement.
 */
export function RequestDescription({
  text,
  content,
}: {
  readonly text: string;
  readonly content: EngagementsContent;
}) {
  return (
    <section className={styles.file} aria-label={content.requestDescription.heading}>
      <ItemIcon contained icon={<Icon name="note-01" size="md" tone="primary" decorative />} />
      <span className={styles.body}>
        <Typography as="span" variant="text-md" weight="bold">
          {content.requestDescription.heading}
        </Typography>
        <Typography as="p" variant="text-sm">
          <bdi>{text}</bdi>
        </Typography>
      </span>
    </section>
  );
}
