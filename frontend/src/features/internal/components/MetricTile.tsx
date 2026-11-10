import type { IconName } from '@ds/primitives';
import { IconTile } from '../../../shared/workspace/IconTile';
import styles from './MetricTile.module.css';

/**
 * P-22 Metric Tile — a derived operational count that doubles as a drill-in link
 * to the inbox filtered by the tile's status. Rendered as a single focusable
 * anchor whose accessible name is the value + label (composition-only; the
 * `Metric` DS component is Missing, `G15`). Not colour-only: the number and label
 * carry the meaning.
 *
 * SR-Home-v2 (`.v2-kpis li`): one cell of the joined KPI strip in the page
 * hero — icon tile, then the figure over its label and the week's change. The
 * strip (the list) draws the card and the rules between cells; the tile draws
 * none of its own.
 */
export function MetricTile({
  icon,
  value,
  label,
  href,
  delta,
}: {
  readonly icon: IconName;
  readonly value: string;
  readonly label: string;
  readonly href: string;
  /**
   * The week-on-week change, already worded. ⚠️ Absent means «no comparison
   * exists», not «no change» — the two are different facts and the tile shows
   * nothing rather than «٠».
   */
  readonly delta?: string;
}) {
  return (
    <a className={styles.tile} href={href}>
      <IconTile icon={icon} size="lg" />
      <span className={styles.text}>
        <span className={styles.value}>{value}</span>
        <span className={styles.label}>{label}</span>
        {delta != null && <span className={styles.delta}>{delta}</span>}
      </span>
    </a>
  );
}
