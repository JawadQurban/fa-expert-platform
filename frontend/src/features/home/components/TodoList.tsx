import { Button, Typography } from '@ds/primitives';
import type { IconName } from '@ds/primitives';
import type { Locale } from '@/types';
import { expertHubPaths } from '../../../app/router/paths';
import { SlaBadge } from '../../../shared/components/SlaBadge';
import { IconTile } from '../../../shared/workspace/IconTile';
import type { IconTileTone } from '../../../shared/workspace/IconTile';
import { formatDate } from '../../../shared/formatting';
import { getMyApplicationsContent } from '../../applications/myApplications.content';
import { getEngagementsContent } from '../../engagements/engagements.content';
import type { HomeContent } from '../home.content';
import type { HomeTodoDto, HomeTodoKind } from '../home.types';
import styles from './TodoList.module.css';

/**
 * «بانتظارك» (`TR-Home-v2`, P-395) — the moves the trainer owes, one row each:
 * what kind of move, what it is about, the offer's countdown where there is
 * one, and the way to the page where the move is made.
 *
 * Everything is the server's (`GET v1/me/home` → `todos`): which items exist,
 * their order and the countdown. The page renders, it never decides — the same
 * rule the offers page keeps for the response window (P-J4).
 */

const ICONS: Readonly<Record<HomeTodoKind, IconName>> = {
  offer: 'co-present',
  agreement: 'task-edit-01',
  interview: 'task-daily-01',
  material: 'note-add',
  draft: 'note-edit',
};

const TONES: Readonly<Record<HomeTodoKind, IconTileTone>> = {
  offer: 'warning',
  agreement: 'primary',
  interview: 'warning',
  material: 'primary',
  draft: 'primary',
};

/** The countdown, phrased from the server's `daysRemaining` alone (as OfferCard). */
function slaLabel(daysRemaining: number, locale: Locale): string {
  const copy = getEngagementsContent(locale).offers;
  if (daysRemaining < 0) {
    return copy.slaExpired;
  }
  return daysRemaining <= 1 ? copy.slaLastDay : copy.slaRemaining(daysRemaining);
}

interface Row {
  readonly title: string;
  readonly detail: string;
  readonly href: string;
  readonly cta: string;
  readonly primary: boolean;
}

function rowFor(item: HomeTodoDto, content: HomeContent, locale: Locale): Row {
  const apps = getMyApplicationsContent(locale);
  const engagements = getEngagementsContent(locale).engagements;
  const separator = locale === 'ar' ? '، ' : ', ';
  const services = item.services.map((service) => apps.services[service]).join(separator);
  const withServices = (head: string) => (services === '' ? head : `${head} · ${services}`);
  const seat = (reference: string | null) =>
    item.slotNumber == null
      ? (reference ?? '')
      : `${reference ?? ''} — ${content.todo.slot(item.slotNumber)}`;

  switch (item.kind) {
    case 'offer':
      return {
        title: item.programName ?? item.reference ?? '',
        detail: seat(item.reference),
        href: expertHubPaths.engagements,
        cta: content.todo.offerCta,
        primary: true,
      };
    case 'agreement':
      return {
        title: content.todo.agreementTitle,
        detail: withServices(item.reference ?? ''),
        href: expertHubPaths.applicationDetail(item.targetId),
        cta: content.todo.detailsCta,
        primary: false,
      };
    case 'interview':
      return {
        title: content.todo.interviewTitle,
        detail: withServices(item.reference ?? ''),
        href: expertHubPaths.applicationDetail(item.targetId),
        cta: content.todo.detailsCta,
        primary: false,
      };
    case 'material':
      return {
        title: engagements.statuses[item.status ?? 'awaiting_upload'],
        detail:
          item.programName == null
            ? seat(item.reference)
            : `${item.programName} · ${seat(item.reference)}`,
        href: expertHubPaths.submissions,
        cta: content.todo.uploadCta,
        primary: false,
      };
    case 'draft':
      return {
        title: services === '' ? content.todo.draftNoReference : services,
        detail:
          item.updatedAt == null
            ? content.todo.draftNoReference
            : `${content.todo.draftNoReference} · ${content.todo.updated(
                formatDate(item.updatedAt, locale, { dateStyle: 'medium' })
              )}`,
        href: expertHubPaths.applicationsNew,
        cta: content.todo.draftCta,
        primary: false,
      };
  }
}

export function TodoList({
  todos,
  content,
  locale,
}: {
  readonly todos: readonly HomeTodoDto[];
  readonly content: HomeContent;
  readonly locale: Locale;
}) {
  return (
    <ul className={styles.list}>
      {todos.map((item) => {
        const row = rowFor(item, content, locale);
        const titleId = `eh-home-todo-${item.kind}-${item.targetId}`;
        return (
          <li key={`${item.kind}-${item.targetId}`} className={styles.row}>
            <IconTile icon={ICONS[item.kind]} tone={TONES[item.kind]} size="lg" />
            <div className={styles.text}>
              <Typography as="span" variant="text-xs" color="muted">
                {content.todo.kinds[item.kind]}
              </Typography>
              <Typography as="span" variant="text-md" weight="semibold" id={titleId}>
                <bdi>{row.title}</bdi>
              </Typography>
              <Typography as="span" variant="text-sm" color="muted">
                <bdi>{row.detail}</bdi>
              </Typography>
            </div>
            <span className={styles.chip}>
              {item.sla != null && (
                <SlaBadge state={item.sla.state} label={slaLabel(item.sla.daysRemaining, locale)} />
              )}
            </span>
            <Button
              variant={row.primary ? 'primary' : 'secondary'}
              size="sm"
              href={row.href}
              aria-describedby={titleId}
            >
              {row.cta}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
