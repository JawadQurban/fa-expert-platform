import { useMemo, useState, type ReactNode } from 'react';
import { Alert, Card, DatePicker } from '@ds/composite';
import { Button, Icon, Radio, RadioGroup, Tag, TextInput, Typography } from '@ds/primitives';
import type { IconName } from '@ds/primitives';
import { useLocale } from '@i18n/LocaleProvider';
import { expertHubPaths } from '../../app/router/paths';
import {
  ID_TYPES,
  isBlockedOutcome,
  usesYaqeen,
  validateManualIdentity,
  validateYaqeenInput,
  type IdType,
  type IdentitySessionDto,
  type IdentityValidationCode,
} from './identity.types';
import { getIdentityService, isIdentityProviderNotConfigured } from './identityService';
import type { ExpertHubApiError } from '../../shared/services/apiClient';
import { getIdentityContent } from './identity.content';
import { IconTile } from '../../shared/workspace/IconTile';
import styles from './IdentityGate.module.css';

type OutcomeTone = 'info' | 'success' | 'warning' | 'error';

/**
 * The date of birth travels as `YYYY-MM-DD`, exactly as the native date input
 * sent it; the DS DatePicker works in `Date`. Both directions go through the
 * local calendar date — never `toISOString()`, which shifts a local midnight
 * to the previous day east of UTC (Riyadh is UTC+3).
 */
function parseIsoDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match == null ? null : new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

const OUTCOME_ICON: Record<OutcomeTone, IconName> = {
  info: 'information-circle',
  success: 'task-done-01',
  warning: 'alert-02',
  error: 'alert-diamond',
};

/**
 * **J-01's Identity Linking layer** — the prerequisite step before the
 * application form. The journey calls it "a supporting rule set, not a
 * feature… applies as a prerequisite layer before form completion begins", and
 * that is exactly how it is placed: the form does not render until this resolves.
 *
 * It walks J-01's two independent decisions in order:
 *
 * 1. **Which verification path?** (§3A) — the ID-type choice decides whether
 *    Yaqeen applies at all. Foreigners and GCC nationals have no Yaqeen call, so
 *    they are not shown one; the page says why rather than leaving it looking
 *    broken.
 * 2. **Which account outcome?** (§3B, §5) — resolved the moment Yaqeen succeeds
 *    for citizens/residents ("early enough to block duplicates before effort is
 *    wasted"), and deliberately **deferred to submission** for the manual path.
 *
 * Two of the five outcomes stop the applicant, and both **name where to go
 * instead**: an active trainer is sent to add a service (J-03, never a new
 * J-01), and an open application is linked for tracking. A block with no exit
 * is a dead end, and J-01 specifies the exits.
 *
 * ⚠️ Yaqeen and FA.Auth live behind `identityService`; this component
 * never touches either.
 *
 * **RB-01 — fails closed.** When no identity provider is configured, the
 * service refuses every call, and the gate replaces itself with a sign-in
 * prompt. It never shows a verification result it did not receive.
 */
export function IdentityGate({
  onResolved,
}: {
  readonly onResolved: (session: IdentitySessionDto) => void;
}) {
  const { locale } = useLocale();
  const content = useMemo(() => getIdentityContent(locale), [locale]);
  const service = getIdentityService();

  const [idType, setIdType] = useState<IdType | ''>('');
  const [nationalId, setNationalId] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [fullName, setFullName] = useState('');

  const [issues, setIssues] = useState<readonly IdentityValidationCode[]>([]);
  const [busy, setBusy] = useState(false);
  const [yaqeenFailed, setYaqeenFailed] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [session, setSession] = useState<IdentitySessionDto | null>(null);

  /** A refusal that is not the applicant's to fix is never shown as a mismatch. */
  const failWith = (error: ExpertHubApiError) => {
    if (isIdentityProviderNotConfigured(error)) {
      setUnavailable(true);
    } else {
      setLoadFailed(true);
    }
  };

  const errorFor = (code: IdentityValidationCode) =>
    issues.includes(code) ? content.errors[code] : undefined;

  /** §3B — resolve the account, then hand the whole session up. */
  const resolveAndReport = async (identity: Parameters<typeof service.resolveAccount>[0]) => {
    const resolution = await service.resolveAccount(identity);
    if (!resolution.ok) {
      failWith(resolution.error);
      return;
    }
    // Governing rule 2 — a guest cannot save a draft. `matched-eligible` is the
    // only outcome that links an account without a sign-in.
    const accountLinked = resolution.value.outcome === 'matched-eligible';
    setSession({
      identity,
      resolution: resolution.value,
      accountLinked,
      canSaveDraft: accountLinked,
    });
  };

  const submitYaqeen = async () => {
    const input = { nationalId, dateOfBirth };
    const found = validateYaqeenInput(input);
    setIssues(found);
    if (found.length > 0) {
      return;
    }
    setBusy(true);
    setYaqeenFailed(false);
    setLoadFailed(false);
    const result = await service.verifyWithYaqeen(input);
    if (!result.ok) {
      setBusy(false);
      // §5 row 1 — a failed verification (422) blocks progress with a clear
      // error. Anything else is not a mismatch, and is not reported as one.
      if (result.error.status === 422) {
        setYaqeenFailed(true);
      } else {
        failWith(result.error);
      }
      return;
    }
    await resolveAndReport(result.value);
    setBusy(false);
  };

  const submitManual = async () => {
    const input = { documentNumber, dateOfBirth, fullName };
    const found = validateManualIdentity(input);
    setIssues(found);
    if (found.length > 0) {
      return;
    }
    setBusy(true);
    setLoadFailed(false);
    const result = await service.recordManualIdentity(input);
    if (!result.ok) {
      setBusy(false);
      failWith(result.error);
      return;
    }
    await resolveAndReport(result.value);
    setBusy(false);
  };

  /** P-395 — the DS DatePicker, on the Gregorian calendar the value is in. */
  const dobPicker = (label: string) => (
    <DatePicker
      label={label}
      value={dateOfBirth === '' ? null : parseIsoDate(dateOfBirth)}
      onChange={(date) => setDateOfBirth(toIsoDate(date))}
      locale={locale}
      calendar="gregorian"
      requiredField
      errorText={errorFor('dob-required')}
      placeholder={content.datePicker.placeholder}
      todayLabel={content.datePicker.todayLabel}
      previousMonthLabel={content.datePicker.previousMonthLabel}
      nextMonthLabel={content.datePicker.nextMonthLabel}
      yearDropdownLabel={content.datePicker.yearDropdownLabel}
    />
  );

  /*
   * Redesign (`.v2-idc2`): one card, two panes. The side pane names the step
   * and, while the gate is open, holds the ID-type choice; the main pane holds
   * the path-specific form, or the outcome once there is one. The `<h2>` stays
   * in the side pane in every state — the page's section is labelled by it.
   */
  const shell = (main: ReactNode, side?: ReactNode) => (
    <Card effect="stroke" className={styles.gate}>
      <div className={styles.panes}>
        <div className={styles.side}>
          <div className={styles.head}>
            <IconTile icon="task-done-01" size="lg" />
            <div className={styles.headText}>
              <span className={styles.eyebrow}>{content.eyebrow}</span>
              <Typography
                as="h2"
                id="eh-identity-heading"
                variant="display-md"
                weight="bold"
                tabIndex={-1}
                className={styles.heading}
              >
                {content.heading}
              </Typography>
              <Typography as="p" variant="text-md" color="muted">
                {content.description}
              </Typography>
            </div>
          </div>
          {side}
        </div>
        <div className={styles.main}>{main}</div>
      </div>
    </Card>
  );

  /** One outcome of J-01 §5 — a tinted block with its icon, words and exit. */
  const outcomeBlock = (
    tone: OutcomeTone,
    role: 'status' | 'alert',
    title: string,
    body: string,
    action: ReactNode
  ) => (
    <div className={styles.outcome} data-tone={tone} role={role}>
      <IconTile icon={OUTCOME_ICON[tone]} tone={tone} size="lg" />
      <div className={styles.outcomeText}>
        <Typography as="p" variant="text-lg" weight="bold">
          {title}
        </Typography>
        <Typography as="p" variant="text-md" color="muted">
          {body}
        </Typography>
      </div>
      <div className={styles.outcomeAction}>{action}</div>
    </div>
  );

  /* ── RB-01 — no provider: sign in instead ───────────────────────────────── */
  if (unavailable) {
    return shell(
      outcomeBlock(
        'error',
        'alert',
        content.unavailable.title,
        content.unavailable.body,
        <Button variant="primary" size="md" href={expertHubPaths.login}>
          {content.guest.signInAction}
        </Button>
      )
    );
  }

  /* ── outcome ────────────────────────────────────────────────────────────── */
  if (session != null) {
    const { outcome, existingApplicationId } = session.resolution;

    /*
     * Who was verified, said once above the outcome — only when Yaqeen did the
     * verifying (`verified` is Yaqeen-only), so the source tag is never a claim
     * about a manually entered identity.
     */
    const verifiedStrip = session.identity.verified && (
      <div className={styles.verified}>
        <IconTile icon="task-done-01" tone="success" />
        <div className={styles.verifiedText}>
          <Typography as="p" variant="text-sm" color="muted">
            {content.outcomes.verifiedTitle}
          </Typography>
          <Typography as="p" variant="text-md" weight="bold">
            {session.identity.fullName}
          </Typography>
        </div>
        <Tag variant="success" size="sm">
          {content.yaqeen.sourceTag}
        </Tag>
      </div>
    );

    if (isBlockedOutcome(outcome)) {
      const blocked =
        outcome === 'blocked-trainer'
          ? {
              title: content.outcomes.blockedTrainerTitle,
              body: content.outcomes.blockedTrainerBody,
              action: content.outcomes.blockedTrainerAction,
              // §5 — an accredited trainer goes to J-03, never a new J-01.
              href: expertHubPaths.profile,
            }
          : {
              title: content.outcomes.blockedOpenTitle,
              body: content.outcomes.blockedOpenBody,
              action: content.outcomes.blockedOpenAction,
              href:
                existingApplicationId == null
                  ? expertHubPaths.applications
                  : expertHubPaths.applicationDetail(existingApplicationId),
            };
      return shell(
        <>
          {verifiedStrip}
          {outcomeBlock(
            'warning',
            'status',
            blocked.title,
            blocked.body,
            <Button variant="primary" size="md" href={blocked.href}>
              {blocked.action}
            </Button>
          )}
        </>
      );
    }

    const proceed: { tone: OutcomeTone; title: string; body: string } =
      outcome === 'matched-eligible'
        ? {
            tone: 'success',
            title: content.outcomes.matchedTitle,
            body: content.outcomes.matchedBody,
          }
        : outcome === 'deferred'
          ? {
              tone: 'info',
              title: content.outcomes.verifiedTitle,
              body: content.manual.deferredNote,
            }
          : {
              tone: 'info',
              title: content.outcomes.noMatchTitle,
              body: content.outcomes.noMatchBody,
            };

    return shell(
      <>
        {verifiedStrip}
        {outcomeBlock(
          proceed.tone,
          'status',
          proceed.title,
          proceed.body,
          <Button variant="primary" size="md" onClick={() => onResolved(session)}>
            {content.outcomes.continueToForm}
          </Button>
        )}
      </>
    );
  }

  /* ── the gate itself ────────────────────────────────────────────────────── */
  return shell(
    <>
      {idType === '' && (
        <div className={styles.prompt}>
          <IconTile icon="search-focus" />
          <Typography as="p" variant="text-md" color="muted">
            {content.chooseTypePrompt}
          </Typography>
        </div>
      )}

      {idType !== '' && usesYaqeen(idType) && (
        <div className={styles.form}>
          <div className={styles.formHead}>
            <Typography as="h3" variant="text-lg" weight="bold">
              {content.yaqeen.heading}
            </Typography>
            <Typography as="p" variant="text-md" color="muted">
              {content.yaqeen.description}
            </Typography>
          </div>
          {yaqeenFailed && (
            <Alert tone="error" role="alert" title={content.yaqeen.failedTitle}>
              {content.yaqeen.failedBody}
            </Alert>
          )}
          <div className={styles.fields}>
            <TextInput
              label={content.yaqeen.nationalIdLabel}
              helperText={content.yaqeen.nationalIdHint}
              value={nationalId}
              onChange={(event) => setNationalId(event.target.value)}
              requiredField
              inputMode="numeric"
              errorText={errorFor('national-id-required') ?? errorFor('national-id-format')}
            />
            {dobPicker(content.yaqeen.dobLabel)}
          </div>
          <div className={styles.formAction}>
            <Button variant="primary" size="lg" disabled={busy} onClick={() => void submitYaqeen()}>
              {busy ? content.yaqeen.verifying : content.yaqeen.submit}
            </Button>
          </div>
        </div>
      )}

      {idType !== '' && !usesYaqeen(idType) && (
        <div className={styles.form}>
          <div className={styles.formHead}>
            <Typography as="h3" variant="text-lg" weight="bold">
              {content.manual.heading}
            </Typography>
            {/* §3A — say that no Yaqeen path exists here, so its absence is a rule. */}
            <Typography as="p" variant="text-md" color="muted">
              {content.manual.description}
            </Typography>
          </div>
          <div className={styles.fields}>
            <TextInput
              label={content.manual.documentNumberLabel}
              helperText={content.manual.documentNumberHint}
              value={documentNumber}
              onChange={(event) => setDocumentNumber(event.target.value)}
              requiredField
              errorText={errorFor('document-number-required')}
            />
            {dobPicker(content.manual.dobLabel)}
            <div className={styles.fullWidth}>
              <TextInput
                label={content.manual.fullNameLabel}
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                requiredField
                errorText={errorFor('full-name-required')}
              />
            </div>
          </div>
          {/* J-01 §3B — matching for this path happens at submission. */}
          <Alert tone="info" role="note">
            {content.manual.deferredNote}
          </Alert>
          <div className={styles.formAction}>
            <Button variant="primary" size="lg" disabled={busy} onClick={() => void submitManual()}>
              {content.manual.submit}
            </Button>
          </div>
        </div>
      )}

      {loadFailed && (
        <Alert tone="error" role="alert">
          {content.loadError}
        </Alert>
      )}
    </>,
    <>
      <RadioGroup
        legend={content.idTypeLegend}
        value={idType}
        className={styles.types}
        onValueChange={(value) => {
          setIdType(value as IdType);
          setIssues([]);
          setYaqeenFailed(false);
        }}
      >
        {ID_TYPES.map((type) => (
          <Radio
            key={type}
            value={type}
            label={content.idTypes[type]}
            description={content.idTypeHints[type]}
            className={styles.typeCard}
          />
        ))}
      </RadioGroup>

      {/* Governing rule 3 — verification is not eligibility. */}
      <p className={styles.note}>
        <Icon name="information-circle" size="sm" tone="inherit" decorative />
        <span>{content.verificationNote}</span>
      </p>
    </>
  );
}
