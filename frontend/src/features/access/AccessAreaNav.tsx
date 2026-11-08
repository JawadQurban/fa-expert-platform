import { expertHubPaths } from '../../app/router/paths';
import { SectionTabs } from '../../shared/workspace/SectionTabs';
import type { AccessContent } from './access.content';

/**
 * The two CAP-08 screens are one administrative area — §8.8 governs roles,
 * permissions and their assignment together — so the header carries the area
 * once and the screens carry each other.
 *
 * Drawn by the shared `SectionTabs` (the redesign's pill strip under the page
 * hero). The current screen stays a link rather than becoming inert text:
 * `aria-current` is what announces "you are here", and removing the link would
 * move focus order between the two pages for no gain.
 */
export function AccessAreaNav({
  content,
  current,
}: {
  readonly content: AccessContent;
  readonly current: 'permissions' | 'users';
}) {
  return (
    <SectionTabs
      label={content.nav.label}
      current={current}
      tabs={[
        {
          id: 'permissions',
          href: expertHubPaths.internalAccessPermissions,
          label: content.nav.permissions,
        },
        { id: 'users', href: expertHubPaths.internalAccessUsers, label: content.nav.users },
      ]}
    />
  );
}
