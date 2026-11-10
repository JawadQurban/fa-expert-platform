import { expertHubPaths } from '../../app/router/paths';
import { SectionTabs } from '../../shared/workspace/SectionTabs';
import type { NotificationsContent } from './notifications.content';

/**
 * §8.7 puts four screens in one pair of hands, so the header carries the area
 * once and the screens carry each other — the same shape as CAP-08's pair.
 *
 * Drawn by the shared `SectionTabs` (the redesign's pill strip under the page
 * hero). The current screen stays a link rather than becoming inert text:
 * `aria-current` is what announces "you are here", and removing the link would
 * change focus order between the four pages for no gain.
 */
export function NotificationsAreaNav({
  content,
  current,
}: {
  readonly content: NotificationsContent;
  readonly current: 'matrix' | 'templates' | 'sla' | 'log';
}) {
  return (
    <SectionTabs
      label={content.nav.label}
      current={current}
      tabs={[
        {
          id: 'matrix',
          href: expertHubPaths.internalNotificationMatrix,
          label: content.nav.matrix,
        },
        {
          id: 'templates',
          href: expertHubPaths.internalNotificationTemplates,
          label: content.nav.templates,
        },
        { id: 'sla', href: expertHubPaths.internalSlaConsole, label: content.nav.sla },
        { id: 'log', href: expertHubPaths.internalNotificationLog, label: content.nav.log },
      ]}
    />
  );
}
