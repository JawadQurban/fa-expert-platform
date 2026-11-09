import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Alert, EmptyState, Loading } from '@ds/composite';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Avatar,
  Button,
  Icon,
  Radio,
  RadioGroup,
  Select,
  Tag,
  TextInput,
  Typography,
} from '@ds/primitives';
import { useLocale } from '@i18n/LocaleProvider';
import { getAccessService } from './accessService';
import { getAccessContent, type AccessContent } from './access.content';
import { AccessAreaNav } from './AccessAreaNav';
import {
  ROLE_CODES,
  SCOPED_ROLE,
  validateAssignRole,
  type AccessAuditEntryDto,
  type AccessValidationCode,
  type AssignRoleInput,
  type CentreDto,
  type FastProfileDto,
  type RoleCode,
  type UserAccessDto,
} from './access.types';
import styles from './AccessPage.module.css';
import type { ExpertHubApiError } from '../../shared/services/apiClient';
import { describeLoadFailure } from '../../shared/errors/loadFailure';
import { PageLoadError } from '../../shared/components/PageLoadError';
import { WorkspacePage } from '../../shared/workspace/WorkspacePage';
import { PageHead } from '../../shared/workspace/PageHead';
import { Panel } from '../../shared/workspace/Panel';
import { IconTile } from '../../shared/workspace/IconTile';
import { dateFormatter } from '../../shared/formatting';

/**
 * EH-INT-14 — users and the roles they hold (**CAP-08 / `F-0802`**), at
 * `/expert-hub/internal/access/users`.
 *
 * `US-0802`: "assign one or more roles to each user, so everyone reaches what
 * their work needs and no more."
 *
 * The screen grants **roles, never permissions** — `BR-0801`. There is no
 * control here that names a permission, because the service has no operation
 * that would accept one.
 *
 * The centre coordinator is the one role §8.8.5 scopes to a single centre, and
 * the form mirrors the type union that encodes it: choosing that role reveals a
 * required centre, and choosing any other hides it. A coordinator without a
 * centre cannot be submitted, because `AssignRoleInput` cannot express one.
 */

type Phase = 'loading' | 'error' | 'ready';

/**
 * What the Financial Academy already knows about this person, shown beside the
 * roles Expert Hub grants them.
 *
 * ⚠️ **It grants nothing, and the screen has to make that obvious.** `BR-0801`
 * and `P-181` fix that access comes from the six roles above; FAST's own roles
 * sit here because an administrator deciding what to grant is better off seeing
 * that the Academy already calls this person a centre coordinator than
 * inferring it from an email address. So the panel is visually separated, is
 * plain text with no control in it, and says outright that it decides nothing.
 *
 * The date is not decoration: the record is read at sign-in (`P-227`), so it is
 * exactly as fresh as this person's last visit and never claims otherwise.
 */
function FastRecord({
  profile,
  copy,
  format,
}: {
  readonly profile: FastProfileDto | undefined;
  readonly copy: AccessContent['users'];
  readonly format: (iso: string) => string;
}) {
  if (!profile) {
    // Absent is a fact worth stating — see `UserAccessDto.fastProfile`.
    return (
      <p className={styles.quietLine}>
        <Icon name="task-daily-01" size="sm" tone="inherit" decorative />
        {copy.fastNever}
      </p>
    );
  }

  /* Each value of a list keeps its own element, so a reader (and a test) can
     find one role among several. */
  const joined = (values: readonly string[]) =>
    values.map((value, index) => (
      <Fragment key={`${index}-${value}`}>
        {index > 0 && ' · '}
        <span>
          <bdi>{value}</bdi>
        </span>
      </Fragment>
    ));

  const facts: readonly (readonly [string, ReactNode])[] = [
    ...(profile.idNumber ? ([[copy.fastIdNumber, <bdi>{profile.idNumber}</bdi>]] as const) : []),
    ...(profile.organization
      ? ([[copy.fastOrganization, <bdi>{profile.organization}</bdi>]] as const)
      : []),
    ...(profile.jobTitle ? ([[copy.fastJobTitle, <bdi>{profile.jobTitle}</bdi>]] as const) : []),
    ...(profile.isEmployee ? ([[copy.fastEmployee, copy.fastYes]] as const) : []),
    ...(profile.fastRoles.length > 0
      ? ([[copy.fastRoles, joined(profile.fastRoles)]] as const)
      : []),
    ...(profile.expertPowers.length > 0
      ? ([
          [
            copy.fastPowers,
            joined(profile.expertPowers.map((power) => copy.fastPowerNames[power])),
          ],
        ] as const)
      : []),
  ];

  return (
    <div className={styles.fastPanel}>
      <div className={styles.fastHead}>
        <IconTile icon="home-01" />
        <Typography as="h3" variant="text-sm" weight="bold">
          {copy.fastHeading}
        </Typography>
      </div>
      <Typography as="p" variant="text-xs" color="muted">
        {copy.fastNote}
      </Typography>

      {facts.length > 0 && (
        <dl className={styles.fastFacts}>
          {facts.map(([label, value]) => (
            <div key={label} className={styles.fastFact}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}

      <p className={styles.quietLine}>
        <Icon name="task-daily-01" size="sm" tone="inherit" decorative />
        {copy.fastSynced(format(profile.lastSyncedAt))}
      </p>
    </div>
  );
}

interface AssignDraft {
  /** `''` is "nothing chosen yet" — never sent, the button stays disabled. */
  readonly roleCode: RoleCode | '';
  readonly scopeRef: string;
}

const EMPTY_DRAFT: AssignDraft = { roleCode: '', scopeRef: '' };

export default function UserRoleAssignmentPage() {
  const { locale } = useLocale();
  const content = useMemo(() => getAccessContent(locale), [locale]);
  const copy = content.users;
  const service = getAccessService();

  const [phase, setPhase] = useState<Phase>('loading');
  const [loadError, setLoadError] = useState<ExpertHubApiError | null>(null);
  const [users, setUsers] = useState<readonly UserAccessDto[]>([]);
  const [audit, setAudit] = useState<readonly AccessAuditEntryDto[]>([]);
  const [centres, setCentres] = useState<readonly CentreDto[]>([]);
  const [query, setQuery] = useState('');
  const [drafts, setDrafts] = useState<Readonly<Record<string, AssignDraft>>>({});
  const [issues, setIssues] = useState<Readonly<Record<string, readonly AccessValidationCode[]>>>(
    {}
  );
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const loadedOnce = useRef(false);
  // The selected person lives in the address (`?user=`), so the list's rows
  // are real links and a selection can be shared or reloaded.
  const [searchParams] = useSearchParams();
  const selectedParam = searchParams.get('user');
  const focusDetail = useRef(false);

  useEffect(() => {
    document.title = copy.documentTitle;
  }, [copy.documentTitle]);

  useEffect(() => {
    let cancelled = false;
    if (!loadedOnce.current) {
      setPhase('loading');
    }
    void Promise.all([
      service.listUsers(query),
      service.listAuditTrail(),
      service.listCentres(),
    ]).then(([usersResult, auditResult, centresResult]) => {
      if (cancelled) {
        return;
      }
      if (!usersResult.ok) {
        setLoadError(usersResult.error);
        setPhase('error');
        return;
      }
      setUsers(usersResult.value);
      setAudit(auditResult.ok ? auditResult.value : []);
      setCentres(centresResult.ok ? centresResult.value : []);
      setPhase('ready');
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, reloadKey]);

  useEffect(() => {
    if (phase === 'ready' && !loadedOnce.current) {
      loadedOnce.current = true;
      document.getElementById('eh-access-users-title')?.focus();
    }
  }, [phase]);

  // A chosen person's detail may sit below the list on a narrow screen, so a
  // selection moves focus to it — never on the first load.
  useEffect(() => {
    if (focusDetail.current) {
      focusDetail.current = false;
      document.getElementById('eh-access-user-detail-title')?.focus();
    }
  }, [selectedParam]);

  const refreshAudit = () => {
    void service.listAuditTrail().then((result) => {
      if (result.ok) {
        setAudit(result.value);
      }
    });
  };

  const replaceUser = (updated: UserAccessDto) => {
    setUsers((current) => current.map((user) => (user.userId === updated.userId ? updated : user)));
  };

  const draftFor = (userId: string): AssignDraft => drafts[userId] ?? EMPTY_DRAFT;

  const setDraft = (userId: string, next: AssignDraft) => {
    setDrafts((current) => ({ ...current, [userId]: next }));
  };

  const assign = (user: UserAccessDto) => {
    const draft = draftFor(user.userId);
    if (draft.roleCode === '') {
      return;
    }
    // The union is the guard: a coordinator carries a centre, nothing else can.
    const input: AssignRoleInput =
      draft.roleCode === SCOPED_ROLE
        ? { roleCode: 'centre_coordinator', scopeRef: draft.scopeRef }
        : { roleCode: draft.roleCode };

    const found = validateAssignRole(input, user.roles);
    setIssues((current) => ({ ...current, [user.userId]: found }));
    if (found.length > 0) {
      return;
    }

    setFailed(false);
    void service.assignRole(user.userId, input).then((result) => {
      if (!result.ok) {
        setFailed(true);
        return;
      }
      replaceUser(result.value);
      setDraft(user.userId, EMPTY_DRAFT);
      refreshAudit();
    });
  };

  const revoke = (user: UserAccessDto, roleCode: RoleCode) => {
    setFailed(false);
    void service.revokeRole(user.userId, roleCode).then((result) => {
      if (!result.ok) {
        setFailed(true);
        return;
      }
      replaceUser(result.value);
      refreshAudit();
    });
  };

  if (phase === 'loading') {
    return (
      <WorkspacePage label={copy.title}>
        <Loading variant="skeleton" lines={5} label={copy.title} />
      </WorkspacePage>
    );
  }

  // A denial is not a load failure: `P-190`'s gate answers 403 with the
  // feature it wanted, and telling someone their system broke sends them
  // to the wrong person for help.
  const failure = describeLoadFailure(loadError, locale, {
    title: content.errors.loadTitle,
    body: content.errors.loadBody,
  });

  // The page keeps its hero and its area tabs when the list cannot load
  // (ADM-Users-Error), so the other screen of the area is one step away.
  const head = (
    <>
      <PageHead tone="brand" titleId="eh-access-users-title" title={copy.title} lead={copy.intro} />
      <AccessAreaNav content={content} current="users" />
    </>
  );

  if (phase === 'error') {
    return (
      <WorkspacePage labelledBy="eh-access-users-title">
        {head}
        <PageLoadError
          inPage
          title={failure.title}
          body={failure.body}
          onRetry={failure.canRetry ? () => setReloadKey((key) => key + 1) : undefined}
          retryLabel={content.errors.retry}
        />
      </WorkspacePage>
    );
  }

  const dates = dateFormatter(locale, {
    dateStyle: 'medium',
  });
  const centreOptions = centres.map((centre) => ({
    value: centre.centreId,
    label: locale === 'ar' ? centre.nameAr : centre.nameEn,
  }));

  const selected = users.find((user) => user.userId === selectedParam) ?? users[0];

  const detail = (user: UserAccessDto) => {
    const draft = draftFor(user.userId);
    const found = issues[user.userId] ?? [];
    const blockingIssue = found.includes('scope-required')
      ? content.errors.scopeRequired
      : found.includes('already-assigned')
        ? content.errors.alreadyAssigned
        : null;
    return (
      <Panel label={user.displayName}>
        <div className={styles.userDetail}>
          {/* The person, not just their name (FADS kit, EH-INT-14). */}
          <div className={styles.userIdentity}>
            <Avatar name={user.displayName} size="lg" decorative />
            <div className={styles.userNames}>
              <Typography
                as="h2"
                variant="text-md"
                weight="bold"
                id="eh-access-user-detail-title"
                tabIndex={-1}
              >
                <bdi>{user.displayName}</bdi>
              </Typography>
              <Typography as="p" variant="text-sm" color="muted">
                <bdi>{user.email}</bdi>
              </Typography>
            </div>
          </div>

          {user.roles.length === 0 ? (
            <p className={styles.noRoles}>
              <Icon name="notification-block-01" size="sm" tone="inherit" decorative />
              {copy.noRoles}
            </p>
          ) : (
            <ul className={styles.roleList}>
              {user.roles.map((role) => (
                <li key={role.roleCode} className={styles.roleRow}>
                  <IconTile icon="dashboard-square-setting" />
                  <span className={styles.roleText}>
                    <span>
                      <Typography as="span" variant="text-sm" weight="semibold">
                        {content.roles[role.roleCode]}
                      </Typography>
                      {role.roleCode === 'centre_coordinator' && (
                        <Typography as="span" variant="text-xs" color="muted">
                          {` · ${copy.scopedTo(role.scopeName)}`}
                        </Typography>
                      )}
                    </span>
                    <Typography as="span" variant="text-xs" color="muted">
                      {copy.assignedBy(
                        role.assignedByName,
                        dates.format(new Date(role.assignedAt))
                      )}
                    </Typography>
                  </span>
                  <Button variant="tertiary" size="sm" onClick={() => revoke(user, role.roleCode)}>
                    {copy.revoke(content.roles[role.roleCode])}
                  </Button>
                </li>
              ))}
            </ul>
          )}

          <div className={styles.assignBlock}>
            <Typography as="h3" variant="text-sm" weight="bold" className={styles.assignHeading}>
              <Icon name="add-circle" size="sm" tone="primary" decorative />
              {copy.assignHeading}
            </Typography>
            {/* The refusal, stated at the top of the block as well as under
                its field (ADM-Users-ScopeError / -Already). */}
            {blockingIssue != null && (
              <Alert tone="error" surface="tinted" role="alert">
                {blockingIssue}
              </Alert>
            )}
            {/* P-395 — the role is picked from a radio group, as designed:
                seven fixed roles read better laid out than folded in a list. */}
            <RadioGroup
              legend={copy.roleLegend}
              name={`eh-assign-role-${user.userId}`}
              value={draft.roleCode}
              onValueChange={(value) =>
                setDraft(user.userId, { roleCode: value as RoleCode, scopeRef: '' })
              }
              errorText={
                found.includes('already-assigned') ? content.errors.alreadyAssigned : undefined
              }
            >
              <div className={styles.roleRadios}>
                {ROLE_CODES.map((roleCode) => (
                  <Radio key={roleCode} value={roleCode} label={content.roles[roleCode]} />
                ))}
              </div>
            </RadioGroup>
            <div className={styles.assignRow}>
              {/* §8.8.5 — the coordinator is the only scoped role, so the
                  centre appears with it and disappears with it. */}
              {draft.roleCode === SCOPED_ROLE && (
                <Select
                  label={copy.centreLabel}
                  helperText={copy.centreHint}
                  requiredField
                  value={draft.scopeRef}
                  onValueChange={(value) => setDraft(user.userId, { ...draft, scopeRef: value })}
                  options={centreOptions}
                  errorText={
                    found.includes('scope-required') ? content.errors.scopeRequired : undefined
                  }
                />
              )}
              <Button
                variant="primary"
                size="md"
                disabled={draft.roleCode === ''}
                onClick={() => assign(user)}
              >
                {copy.assign}
              </Button>
            </div>
          </div>
        </div>
      </Panel>
    );
  };

  return (
    <WorkspacePage labelledBy="eh-access-users-title">
      {head}

      {failed && (
        <Alert tone="error" surface="tinted" role="alert">
          {content.errors.actionFailed}
        </Alert>
      )}

      {/* P-395 — master–detail, as designed: the searchable list of people on
          one side, the selected person's roles, assign form and Academy record
          on the other. The same calls and the same checks as before. */}
      <div className={styles.usersLayout}>
        <Panel
          label={copy.listLabel}
          flush={users.length > 0}
          toolbar={
            <TextInput
              label={copy.searchLabel}
              type="search"
              placeholder={copy.searchPlaceholder}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          }
        >
          {users.length === 0 ? (
            <EmptyState
              icon={<Icon name="search-remove" size="featured" tone="neutral" />}
              title={copy.empty}
            />
          ) : (
            <nav aria-label={copy.listLabel}>
              <ul className={styles.userList}>
                {users.map((user) => {
                  const current = user.userId === selected?.userId;
                  const firstRole = user.roles[0];
                  return (
                    <li key={user.userId}>
                      {/* The whole row is one link: its name is the person's
                          name, email and first role, read in that order. */}
                      <Link
                        className={styles.userLink}
                        to={{ search: `?user=${encodeURIComponent(user.userId)}` }}
                        replace
                        preventScrollReset
                        aria-current={current ? 'true' : undefined}
                        onClick={() => {
                          focusDetail.current = true;
                        }}
                      >
                        <Avatar name={user.displayName} size="md" decorative />
                        <span className={styles.userNames}>
                          <Typography as="span" variant="text-sm" weight="bold">
                            <bdi>{user.displayName}</bdi>
                          </Typography>
                          <Typography as="span" variant="text-xs" color="muted">
                            <bdi>{user.email}</bdi>
                          </Typography>
                          {firstRole == null && (
                            <Typography as="span" variant="text-xs" color="muted">
                              {copy.noRoles}
                            </Typography>
                          )}
                        </span>
                        {firstRole != null && (
                          <Tag variant="information" size="sm">
                            {content.roles[firstRole.roleCode]}
                          </Tag>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
          )}
        </Panel>

        {selected != null && (
          <div className={styles.userDetailColumn}>
            {detail(selected)}
            <FastRecord
              profile={selected.fastProfile}
              copy={copy}
              format={(iso) => dates.format(new Date(iso))}
            />
          </div>
        )}
      </div>

      {/* `BR-0806` — assignments and revocations land in the same trail. */}
      <Panel title={content.audit.heading} titleId="eh-access-audit" icon="task-daily-01">
        <p className={styles.auditNote}>
          <Icon name="information-circle" size="sm" tone="inherit" decorative />
          {content.audit.immutableNote}
        </p>
        {audit.length === 0 ? (
          <Typography as="p" variant="text-sm" color="muted">
            {content.audit.empty}
          </Typography>
        ) : (
          <ol className={styles.trail} aria-labelledby="eh-access-audit">
            {audit.slice(0, 12).map((entry) => (
              <li key={entry.entryId} className={styles.trailRow}>
                <span className={styles.trailDot} aria-hidden="true" />
                <span className={styles.trailText}>
                  <Typography as="span" variant="text-sm" weight="medium">
                    <bdi>{locale === 'ar' ? entry.summaryAr : entry.summaryEn}</bdi>
                  </Typography>
                  <Typography as="span" variant="text-xs" color="muted">
                    {content.audit.entry(entry.actorName, dates.format(new Date(entry.occurredAt)))}
                  </Typography>
                </span>
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </WorkspacePage>
  );
}
