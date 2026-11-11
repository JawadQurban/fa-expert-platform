import { useEffect, useState } from 'react';
import { Alert } from '@ds/composite';
import { Button, Icon, Link, Tag, TextInput } from '@ds/primitives';
import { expertHubPaths } from '../../app/router/paths';
import { apiUrl } from '../../shared/services/apiClient';
import type { ExpertHubApiError } from '../../shared/services/apiClient';
import { Panel } from '../../shared/workspace/Panel';
import type { AssignmentsContent } from './assignments.content';
import { getAssignmentService } from './assignmentService';
import {
  prospectiveActions,
  type ProspectiveStatusAction,
  type ProspectiveTrainerDto,
  type ProspectiveTrainerStatus,
} from './prospectiveTrainer.types';
import styles from './ProspectiveTrainersPanel.module.css';

const STATUS_TONE: Readonly<
  Record<ProspectiveTrainerStatus, 'neutral' | 'information' | 'success' | 'warning' | 'error'>
> = {
  new: 'warning',
  contacted: 'information',
  registered: 'information',
  applied: 'information',
  accredited: 'success',
  dropped: 'neutral',
};

/**
 * UAT `BUG-080` — the new trainers the requesting party named by their CV,
 * on the matching page. The team downloads the CV, contacts the person itself
 * (nothing is sent to them from here), links them to their account by user id
 * once they have signed in (`P-350`), and starts their J-02 nomination. The
 * status shown is the server's, which follows the application from then on.
 *
 * The slot does not wait for them: this panel sits beside the ordinary
 * matching, never in its way. Renders nothing when there are no referrals.
 */
export function ProspectiveTrainersPanel({
  requestId,
  content,
  canTrack,
}: {
  readonly requestId: string;
  readonly content: AssignmentsContent;
  /** Matching staff (`F-0503`) track referrals; others only read them. */
  readonly canTrack: boolean;
}) {
  const copy = content.matching.prospective;
  const service = getAssignmentService();
  const [rows, setRows] = useState<readonly ProspectiveTrainerDto[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [userIds, setUserIds] = useState<Readonly<Record<string, string>>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void service.listProspectiveTrainers(requestId).then((result) => {
      if (!active) {
        return;
      }
      if (result.ok) {
        setRows(result.value);
      } else {
        setLoadFailed(true);
      }
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestId]);

  const refusalFor = (error: ExpertHubApiError) =>
    error.message === 'user-not-found'
      ? copy.userNotFound
      : error.message === 'user-already-linked'
        ? copy.alreadyLinked
        : error.message === 'status-changed'
          ? copy.changed
          : copy.failed;

  const settle = (
    prospectiveId: string,
    action: Promise<
      | { readonly ok: true; readonly value: readonly ProspectiveTrainerDto[] }
      | { readonly ok: false; readonly error: ExpertHubApiError }
    >
  ) => {
    setBusy(prospectiveId);
    setRefusal(null);
    void action.then((result) => {
      setBusy(null);
      if (result.ok) {
        setRows(result.value);
      } else {
        setRefusal(refusalFor(result.error));
      }
    });
  };

  const setStatus = (prospectiveId: string, status: ProspectiveStatusAction) =>
    settle(prospectiveId, service.setProspectiveStatus(requestId, prospectiveId, status));

  const link = (prospectiveId: string) =>
    settle(
      prospectiveId,
      service.linkProspectiveTrainer(
        requestId,
        prospectiveId,
        (userIds[prospectiveId] ?? '').trim()
      )
    );

  if (loadFailed) {
    return (
      <Alert tone="error" surface="tinted" role="alert">
        {copy.failed}
      </Alert>
    );
  }
  if (rows == null || rows.length === 0) {
    return null;
  }

  return (
    <Panel title={copy.heading} titleId="eh-matching-prospective" icon="co-present">
      <p className={styles.sub}>{copy.description}</p>
      {refusal != null && (
        <Alert tone="error" surface="tinted" role="alert">
          {refusal}
        </Alert>
      )}
      <ul className={styles.list}>
        {rows.map((row) => {
          const allowed = prospectiveActions(row.status);
          const contact = [row.email, row.mobile].filter(
            (value): value is string => value != null && value !== ''
          );
          return (
            <li key={row.prospectiveId} className={styles.row}>
              <div className={styles.who}>
                <p className={styles.name}>
                  <bdi>{row.fullName}</bdi>
                  <Tag variant={STATUS_TONE[row.status]} size="xs">
                    {copy.statuses[row.status]}
                  </Tag>
                </p>
                {contact.length > 0 && (
                  <p className={styles.sub}>
                    {`${copy.contact}: `}
                    <bdi>{contact.join(' · ')}</bdi>
                  </p>
                )}
                <Link
                  href={apiUrl(row.cv.url)}
                  aria-label={copy.cvLink(row.cv.fileName)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Icon name="download-01" size="sm" tone="inherit" decorative />
                  <bdi>{row.cv.fileName}</bdi>
                </Link>
                {row.linkedUserName != null && (
                  <p className={styles.sub}>{copy.linkedTo(row.linkedUserName)}</p>
                )}
                {row.applicationReference != null && (
                  <p className={styles.sub}>
                    <bdi>{copy.application(row.applicationReference)}</bdi>
                  </p>
                )}
              </div>

              {canTrack && (allowed.contact || allowed.link || allowed.drop) && (
                <div className={styles.actions}>
                  {allowed.link && (
                    <div className={styles.linkForm}>
                      <div className={styles.linkField}>
                        <TextInput
                          label={copy.userIdLabel}
                          helperText={copy.userIdHint}
                          value={userIds[row.prospectiveId] ?? ''}
                          onChange={(event) =>
                            setUserIds((current) => ({
                              ...current,
                              [row.prospectiveId]: event.target.value,
                            }))
                          }
                        />
                      </div>
                      <Button
                        variant="secondary"
                        size="md"
                        disabled={
                          busy === row.prospectiveId ||
                          (userIds[row.prospectiveId] ?? '').trim() === ''
                        }
                        onClick={() => link(row.prospectiveId)}
                      >
                        {copy.link}
                      </Button>
                    </div>
                  )}
                  <div className={styles.buttons}>
                    {allowed.contact && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busy === row.prospectiveId}
                        onClick={() => setStatus(row.prospectiveId, 'contacted')}
                      >
                        {copy.markContacted}
                      </Button>
                    )}
                    {row.status === 'registered' && row.linkedUserId != null && (
                      <Button
                        variant="primary"
                        size="sm"
                        href={expertHubPaths.internalNomination(row.linkedUserId)}
                      >
                        {copy.nominate}
                      </Button>
                    )}
                    {allowed.drop && (
                      <Button
                        variant="tertiary"
                        size="sm"
                        disabled={busy === row.prospectiveId}
                        onClick={() => setStatus(row.prospectiveId, 'dropped')}
                      >
                        {copy.drop}
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
