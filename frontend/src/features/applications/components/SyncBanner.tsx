import { Tag, Typography } from '@ds/primitives';
import type { ApplicationDetailContent } from '../applicationDetail.content';
import type { SyncState } from '../applicationDetail.types';
import { ApplicationActionPanel } from './ApplicationActionPanel';

/**
 * P-08 Synchronization state — shown only post-signature; carries the neutral
 * trainer-facing FAST-sync state (Processing / Synchronized). A stalled/failed
 * sync never reaches here as a raw failure — the service caps it at
 * `processing`, and a sync problem never reverts the Approved business status
 * (`04` §J5).
 *
 * `TR-App-Active-v2` (P-395, reversing §0.9's separate banner): the state now
 * sits INSIDE the action card, as «حالة المزامنة» with its tag and line. It is
 * still distinct from the business Status Badge in the hero — the badge says
 * the application is approved, this says where the copy to the Academy's
 * systems stands — and the data and its two states are unchanged.
 */
export function SyncBanner({
  sync,
  content,
}: {
  readonly sync: SyncState;
  readonly content: ApplicationDetailContent;
}) {
  if (sync === 'none') {
    return null;
  }
  const synchronized = sync === 'synchronized';
  return (
    <ApplicationActionPanel
      content={content}
      tone={synchronized ? 'success' : 'info'}
      icon={synchronized ? 'task-done-01' : 'information-circle'}
      title={content.sync.heading}
      body={
        // A live region, as the banner was: signing moves it to «processing».
        <div role="status">
          <Tag variant={synchronized ? 'success' : 'information'} size="sm">
            {content.sync.labels[sync]}
          </Tag>
          <Typography as="p" variant="text-md">
            {synchronized ? content.sync.synchronizedBody : content.sync.processingBody}
          </Typography>
        </div>
      }
    />
  );
}
