import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Loading } from '@ds/composite';
import { Button, Icon, Tag, Typography } from '@ds/primitives';
import { Breadcrumbs } from '@ds/shell';
import { Container, Section } from '@ds/layout';
import { useLocale } from '@i18n/LocaleProvider';
import type { Locale } from '@/types';
import { expertHubPaths } from '../../app/router/paths';
import type { PublicTrainerProfileDto } from './directory.types';
import { getDirectoryService } from './directoryService';
import { getPublicProfileContent } from './directory.content';
import styles from './PublicTrainerProfilePage.module.css';
import { PageLoadError } from '../../shared/components/PageLoadError';
import { formatNumber } from '../../shared/formatting';
import { apiUrl } from '../../shared/services/apiClient';
import { IconTile } from '../../shared/workspace/IconTile';
import { Panel } from '../../shared/workspace/Panel';
import { RecordHead } from '../../shared/workspace/RecordHead';
import { ClassificationTag } from './components/TrainerCard';

/**
 * EH-PUB-03 — Public Trainer Profile (`/expert-hub/directory/:trainerId`,
 * public). One consented trainer's public profile, limited to what `P-335`
 * publishes: photo, name, classification (a coloured `Tag`, `P-395`), field, the approved short
 * bio (`P-331`) and the programs delivered with the Academy — "with no
 * financial or sensitive personal data" (`BR-1004`, corrected). No rating
 * (`P-40`/`P-41`) and no city.
 *
 * **Privacy-preserving resolution (`BR-1007`):** an unknown id and a
 * consented-withdrawn id are indistinguishable — the service returns the same
 * `404`, and this page renders a single neutral "not available" state for both,
 * never revealing whether a trainer exists but withheld consent. Only a genuine
 * transport failure (status 0 / 5xx) shows the retryable error state.
 *
 * Composition (`TR-Directory-Profile-v2`): breadcrumbs above a rounded brand
 * record hero (avatar, classification, name, programmes figure); the body splits
 * into a main column (bio card, programmes card) and a side card (specialties
 * and the way back to the directory).
 *
 * Consumes **only** `directoryService` (mock now, public Expert Hub API later).
 */

type Phase = 'loading' | 'not-found' | 'error' | 'ready';

/** A delivery year — `useGrouping: false`, so 2024 is not rendered as "2,024". */
function formatYear(value: number, locale: Locale): string {
  return formatNumber(value, locale, { useGrouping: false });
}

export default function PublicTrainerProfilePage() {
  const { locale } = useLocale();
  const content = useMemo(() => getPublicProfileContent(locale), [locale]);
  const { trainerId } = useParams();
  const service = getDirectoryService();

  const [phase, setPhase] = useState<Phase>('loading');
  const [trainer, setTrainer] = useState<PublicTrainerProfileDto | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const loadedOnce = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setPhase('loading');
    if (trainerId == null) {
      setPhase('not-found');
      return;
    }
    void service.getPublicTrainer(trainerId).then((result) => {
      if (cancelled) {
        return;
      }
      if (result.ok) {
        setTrainer(result.value);
        setPhase('ready');
      } else if (result.error.status === 404) {
        // Unknown id OR withheld consent — the same neutral not-found (privacy).
        setPhase('not-found');
      } else {
        setPhase('error');
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trainerId, reloadKey]);

  useEffect(() => {
    if (trainer != null) {
      document.title = content.documentTitle(trainer.name);
    }
  }, [trainer, content]);

  // Focus lands on the profile name (H1) on first successful load.
  useEffect(() => {
    if (phase === 'ready' && !loadedOnce.current) {
      loadedOnce.current = true;
      document.getElementById('eh-profile-title')?.focus();
    }
  }, [phase]);

  const retry = () => setReloadKey((key) => key + 1);

  if (phase === 'loading') {
    return (
      <Section aria-label={content.breadcrumbDirectory}>
        <Container>
          <Loading variant="skeleton" lines={6} label={content.breadcrumbDirectory} />
        </Container>
      </Section>
    );
  }

  if (phase !== 'ready' || trainer == null) {
    // `PUB-Profile-Hidden-v2` / `PUB-Profile-Error-v2`: the breadcrumb stays,
    // with no name in it. A hidden profile offers the way back as the primary
    // action; a transport failure offers the retry alone (the breadcrumb still
    // leads back).
    const notFound = phase === 'not-found';
    return (
      <PageLoadError
        title={notFound ? content.notFound.title : content.errors.loadTitle}
        body={notFound ? content.notFound.body : content.errors.loadBody}
        kind={notFound ? 'notFound' : 'error'}
        onRetry={notFound ? undefined : retry}
        retryLabel={content.errors.retry}
        size="prose"
        breadcrumbs={
          <Breadcrumbs
            items={[
              { label: content.breadcrumbDirectory, href: expertHubPaths.directory },
              { label: content.breadcrumbUnavailable },
            ]}
            label={content.breadcrumbLabel}
          />
        }
        action={
          notFound ? (
            <Button variant="primary" href={expertHubPaths.directory}>
              {content.backToDirectory}
            </Button>
          ) : undefined
        }
      />
    );
  }

  const programCount = trainer.deliveredPrograms.length;

  return (
    <Section>
      <Container className={styles.page}>
        <Breadcrumbs
          items={[
            { label: content.breadcrumbDirectory, href: expertHubPaths.directory },
            { label: trainer.name },
          ]}
          label={content.breadcrumbLabel}
        />

        {/* Identity hero — whitelisted identity only. The classification is a
            coloured Tag above the name (`P-395` reverses `P-335` item 9). */}
        <RecordHead
          tone="brand"
          titleId="eh-profile-title"
          title={trainer.name}
          person={trainer.name}
          personImage={trainer.photoUrl == null ? undefined : apiUrl(trainer.photoUrl)}
          eyebrow={
            <ClassificationTag
              classification={trainer.classification}
              label={content.classifications[trainer.classification]}
              size="md"
            />
          }
          end={
            <div className={styles.stat}>
              <IconTile icon="presentation-01" tone="onBrand" />
              <span className={styles.statText}>
                <span className={styles.statValue}>{formatNumber(programCount, locale)}</span>
                <span className={styles.statLabel}>{content.programsStatLabel}</span>
              </span>
            </div>
          }
        />

        <div className={styles.split}>
          <div className={styles.mainCol}>
            {/* `P-331` — the short bio, added by the owner's ruling of 2026-10-05:
                only the text trainer management approved. */}
            {trainer.bio != null && (
              <Panel title={content.bioHeading} titleId="eh-profile-bio-heading" icon="note-edit">
                <Typography as="p" variant="text-md">
                  {trainer.bio}
                </Typography>
              </Panel>
            )}

            {/* J-24/F2/AC-1 — the programs delivered with the Academy. */}
            <Panel
              title={content.programs.heading}
              titleId="eh-profile-programs-heading"
              icon="task-done-01"
              actions={
                // Decorative repeat of the hero's figure (and of the list length).
                <span
                  className={styles.countChip}
                  data-zero={programCount === 0 || undefined}
                  aria-hidden="true"
                >
                  {formatNumber(programCount, locale)}
                </span>
              }
              flush={programCount > 0}
            >
              {programCount === 0 ? (
                <p className={styles.emptyNote}>
                  <Icon name="information-circle" size="sm" tone="inherit" decorative />
                  {content.programs.empty}
                </p>
              ) : (
                <ul className={styles.programsList}>
                  {trainer.deliveredPrograms.map((program, index) => (
                    // No id on the wire (`P-335`); position + content is stable for a static list.
                    <li
                      key={`${index}-${program.name}-${program.year}`}
                      className={styles.programRow}
                    >
                      <IconTile icon="presentation-01" />
                      <Typography as="span" variant="text-md" weight="semibold">
                        {program.name}
                      </Typography>
                      <Typography as="span" variant="text-sm" color="muted">
                        <bdi>{formatYear(program.year, locale)}</bdi>
                      </Typography>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <div className={styles.sideCol}>
            <Panel
              title={content.specialtiesLabel}
              titleId="eh-profile-specialties-heading"
              icon="dashboard-square-01"
              footer={
                <Button variant="secondary" fullWidth href={expertHubPaths.directory}>
                  {content.backToDirectory}
                </Button>
              }
            >
              <ul className={styles.specialties}>
                {trainer.specialties.map((specialty) => (
                  <li key={specialty}>
                    <Tag variant="neutral" size="md">
                      {content.specialties[specialty] ?? specialty}
                    </Tag>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>
        </div>
      </Container>
    </Section>
  );
}
