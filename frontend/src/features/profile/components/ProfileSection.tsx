import type { ReactNode } from 'react';
import { Typography } from '@ds/primitives';
import type { IconName } from '@ds/primitives';
import { Panel } from '../../../shared/workspace/Panel';
import styles from './ProfileSection.module.css';

/**
 * Shared section card for the profile tabs (redesign `.v2-card` + `.v2-sec-h`):
 * an icon-led `h2` header row with an optional trailing action, ruled off from
 * the body, which opens on the optional one-line description. The card itself
 * is the shared workspace `Panel`, so every profile section has the same edge,
 * header and rhythm as the rest of the portal.
 */
export function ProfileSection({
  id,
  icon,
  title,
  description,
  action,
  className,
  children,
}: {
  readonly id: string;
  readonly icon: IconName;
  readonly title: string;
  readonly description?: string;
  readonly action?: ReactNode;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <Panel
      title={title}
      titleId={`${id}-heading`}
      icon={icon}
      actions={action}
      className={className}
    >
      {description != null && (
        <Typography as="p" variant="text-sm" color="muted" className={styles.description}>
          {description}
        </Typography>
      )}
      {children}
    </Panel>
  );
}
