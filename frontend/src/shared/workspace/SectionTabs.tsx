import type { ReactNode } from 'react';
import { Link } from '@ds/primitives';
import styles from './SectionTabs.module.css';

export interface SectionTab {
  readonly id: string;
  readonly href: string;
  readonly label: ReactNode;
  /** A count beside the label (pending items). */
  readonly count?: number;
}

/**
 * The navigation between the screens of one area — the trainer base and its
 * speakers and bios, the access pair, the four notification screens
 * (redesign `.v2-tabs`). Each tab is a route link; the current screen keeps its
 * link and is marked `aria-current="page"`, which is what announces "you are
 * here" without moving the focus order between the pages.
 *
 * Not the DS `Tabs`: that is an in-page tablist with panels and no `href`. The
 * pill look is drawn with existing tokens until FADS has a segmented-tabs
 * variant (redesign gap G4).
 */
export function SectionTabs({
  label,
  tabs,
  current,
}: {
  /** Names the navigation landmark. */
  readonly label: string;
  readonly tabs: readonly SectionTab[];
  /** The `id` of the tab for the current screen. */
  readonly current: string;
}) {
  return (
    <nav aria-label={label} className={styles.tabs}>
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          href={tab.href}
          className={styles.tab}
          aria-current={tab.id === current ? 'page' : undefined}
        >
          {tab.label}
          {tab.count != null && <span className={styles.count}>{tab.count}</span>}
        </Link>
      ))}
    </nav>
  );
}
