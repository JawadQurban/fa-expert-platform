import { Steps } from '@ds/composite';
import type { StepItem } from '@ds/composite';
import { Panel } from '../../../shared/workspace/Panel';
import type { ApplicationDetailContent } from '../applicationDetail.content';
import type { TimelineStageDto } from '../applicationDetail.types';
import styles from './StatusTimeline.module.css';

/**
 * P-04 Status Timeline — the accreditation stages as the approved `Steps`
 * component. The current stage is programmatically indicated (`Steps` sets
 * `aria-current`); a rejected stage carries the DS error treatment. Stage
 * labels come from content (`P-05` vocabulary) — no copy here.
 *
 * Redesign (`TR-App-*`): a full-width «مراحل الطلب» card under the hero, the
 * steps running across it.
 */
export function StatusTimeline({
  timeline,
  content,
}: {
  readonly timeline: readonly TimelineStageDto[];
  readonly content: ApplicationDetailContent;
}) {
  const current = timeline.find((stage) => stage.state === 'current' || stage.state === 'rejected');
  const steps: StepItem[] = timeline.map((stage) => ({
    id: stage.id,
    label: content.stages[stage.id],
    error: stage.state === 'rejected',
    // BUG-034 — behind them, but exempted rather than passed.
    description: stage.state === 'exempted' ? content.timeline.exempted : undefined,
  }));
  const completedIds = timeline
    .filter((stage) => stage.state === 'complete' || stage.state === 'exempted')
    .map((stage) => stage.id);

  return (
    <Panel title={content.timeline.heading} titleId="eh-timeline-heading" icon="dashboard-circle">
      <div className={styles.steps}>
        <Steps
          steps={steps}
          currentId={current?.id ?? steps[0]?.id ?? ''}
          completedIds={completedIds}
          label={content.timeline.label}
        />
      </div>
    </Panel>
  );
}
