import { Fragment } from 'react';
import type { ReactNode } from 'react';
import { Card } from '@ds/composite';
import { Avatar, Icon, Typography } from '@ds/primitives';
import type { IconName } from '@ds/primitives';
import { IconTile } from './IconTile';
import styles from './RecordHead.module.css';

/** A labelled fact in a record hero's meta grid (`.v2-tpmeta`). */
export interface RecordHeadFact {
  readonly id: string;
  readonly label: ReactNode;
  readonly value: ReactNode;
  readonly icon?: IconName;
}

/** An unlabelled, icon-led fact in a record hero's cell row (`.v2-amcells`). */
export interface RecordHeadCell {
  readonly id: string;
  readonly icon: IconName;
  readonly value: ReactNode;
}

/**
 * The identity head of a staff record page (Option B prototype `.idh`): who or
 * what this record is, one line of facts, its status, and the actions that
 * belong to the record as a whole.
 *
 * A person is shown by their initials; a record with no person behind it (a
 * service request, a file under review) leads with an icon tile instead.
 *
 * `tone="brand"` is the redesign's record hero (`.v2-tphero` / `.v2-amhero`):
 * the same identity on the dark brand surface, with an eyebrow above the name,
 * the status tags beside it, `end` content (an SLA chip) on the far side, and
 * up to three optional bands under it — `facts` (labelled meta grid), `cells`
 * (icon facts) and `rule` (a one-line rule the page works under).
 *
 * ⚠️ The name is the page's `<h1>` even though it is set at the size of a card
 * title — the prototype makes the record, not a page banner, the focal point,
 * and the heading outline still has to start at level one.
 */
export function RecordHead({
  titleId,
  title,
  person,
  personImage,
  icon,
  meta,
  tags,
  actions,
  children,
  tone = 'plain',
  eyebrow,
  end,
  facts,
  cells,
  rule,
}: {
  readonly titleId: string;
  readonly title: ReactNode;
  /** The person's name, for the initials badge. */
  readonly person?: string;
  /** Their photograph, when one exists; initials otherwise. */
  readonly personImage?: string;
  /** Used when there is no person. */
  readonly icon?: IconName;
  /** Facts about the record, shown on one line separated by «·». */
  readonly meta?: readonly ReactNode[];
  /** Status tags. */
  readonly tags?: ReactNode;
  readonly actions?: ReactNode;
  /** Anything the record needs under its head (e.g. a link onward). */
  readonly children?: ReactNode;
  readonly tone?: 'plain' | 'brand';
  /** The stage or area the record is in, above the name. */
  readonly eyebrow?: ReactNode;
  /** Brand only: content on the end side of the identity row (an SLA chip). */
  readonly end?: ReactNode;
  readonly facts?: readonly RecordHeadFact[];
  readonly cells?: readonly RecordHeadCell[];
  readonly rule?: ReactNode;
}) {
  const metaFacts = (meta ?? []).filter((fact) => fact != null && fact !== '');
  const brand = tone === 'brand';

  const metaLine = metaFacts.length > 0 && (
    <p className={styles.meta}>
      {/* Each fact is its own element: it is read, found and matched as
          one statement, not as a fragment of a run-on line. */}
      {metaFacts.map((fact, index) => (
        <Fragment key={index}>
          {index > 0 && <span aria-hidden="true"> · </span>}
          <span>{fact}</span>
        </Fragment>
      ))}
    </p>
  );

  const heading = (
    <Typography
      as="h1"
      id={titleId}
      variant={brand ? 'display-md' : 'text-lg'}
      weight="bold"
      tabIndex={-1}
      className={styles.title}
    >
      {title}
    </Typography>
  );

  const lead =
    person != null ? (
      <Avatar
        name={person}
        src={personImage}
        size={brand ? '2xl' : 'lg'}
        decorative
        className={styles.avatar}
      />
    ) : icon != null ? (
      <IconTile icon={icon} size="lg" tone={brand ? 'onBrand' : 'primary'} />
    ) : null;

  if (!brand) {
    return (
      <Card effect="shadow" className={styles.card}>
        <div className={styles.row}>
          {lead}
          <div className={styles.text}>
            {heading}
            {metaLine}
            {tags != null && <div className={styles.tags}>{tags}</div>}
          </div>
          {actions != null && <div className={styles.actions}>{actions}</div>}
        </div>
        {children}
      </Card>
    );
  }

  return (
    // A plain block, not a <section>: the page frame is already the region this
    // heading names, and a second region of the same name is a duplicate landmark.
    <div className={styles.hero}>
      <div className={styles.row}>
        {lead}
        <div className={styles.text}>
          {eyebrow != null && <span className={styles.eyebrow}>{eyebrow}</span>}
          <div className={styles.titleRow}>
            {heading}
            {tags != null && <div className={styles.tags}>{tags}</div>}
          </div>
          {metaLine}
        </div>
        {(end != null || actions != null) && (
          <div className={styles.actions}>
            {end}
            {actions}
          </div>
        )}
      </div>
      {facts != null && facts.length > 0 && (
        <dl className={styles.facts}>
          {facts.map((fact) => (
            <div key={fact.id} className={styles.fact}>
              <dt>
                {fact.icon != null && <Icon name={fact.icon} size="sm" tone="inherit" decorative />}
                {fact.label}
              </dt>
              <dd>{fact.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {cells != null && cells.length > 0 && (
        <ul className={styles.cells}>
          {cells.map((cell) => (
            <li key={cell.id}>
              <IconTile icon={cell.icon} tone="onBrand" />
              <span>{cell.value}</span>
            </li>
          ))}
        </ul>
      )}
      {rule != null && <div className={styles.rule}>{rule}</div>}
      {children}
    </div>
  );
}
