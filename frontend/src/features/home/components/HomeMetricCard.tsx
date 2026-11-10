import type { IconName } from '@ds/primitives';
import { IconTile } from '../../../shared/workspace/IconTile';
import styles from './HomeMetricCard.module.css';

/**
 * P-22 Metric Tile (personal) — one labelled figure in the home's stats card
 * (redesign `.v2-stats`): an icon tile, the figure, then what it counts. Read
 * as a figure+label, never colour-only (`§18`). The cells are ruled off from
 * each other by the list that holds them (`PortalHomePage.module.css`).
 */
export function HomeMetricCard({
  icon,
  value,
  label,
}: {
  readonly icon: IconName;
  readonly value: string;
  readonly label: string;
}) {
  return (
    <div className={styles.cell}>
      <IconTile icon={icon} />
      {/* The figure is ink, not brand green: four green numbers read as links. */}
      <span className={styles.value}>{value}</span>
      <span className={styles.label}>{label}</span>
    </div>
  );
}
