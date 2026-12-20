import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, EmptyState, Loading } from '@ds/composite';
import { Button, Icon, Select, Tag, TextInput, Textarea, Typography } from '@ds/primitives';
import { useLocale } from '@i18n/LocaleProvider';
import { getNotificationService } from './notificationService';
import { getNotificationsContent } from './notifications.content';
import { NotificationsAreaNav } from './NotificationsAreaNav';
import {
  EMAIL_BRAND_STAGES,
  validateTemplate,
  type EmailBrandStage,
  type NotificationMatrixDto,
  type TemplateInput,
  type TemplateValidationCode,
} from './notification.types';
import type { ExpertHubApiError } from '../../shared/services/apiClient';
import { describeLoadFailure } from '../../shared/errors/loadFailure';
import { PageLoadError } from '../../shared/components/PageLoadError';
import { WorkspacePage } from '../../shared/workspace/WorkspacePage';
import { PageHead } from '../../shared/workspace/PageHead';
import { Panel } from '../../shared/workspace/Panel';
import { NoteList } from '../../shared/workspace/NoteList';
import styles from './NotificationsPage.module.css';
import { dateFormatter } from '../../shared/formatting';

/**
 * EH-INT-12 — bilingual message templates (**CAP-07 / `F-0703`**), at
 * `/expert-hub/internal/notifications/templates`.
 *
 * `US-0703`: "create and edit the approved message templates in Arabic and
 * English **together**, so the Academy's official wording is unified in both."
 *
 * The word «معًا» is the design. The editor puts the two languages side by side
 * and **approval requires both** — a template with one language filled in is a
 * draft, and `BR-0701` forbids routing an unapproved template, so a
 * half-translated message can never reach a recipient.
 *
 * `BR-0704` restricts creating and editing to the System Administrator. That is
 * **server-decided** (`canManageTemplates`, P-J9): this page renders the answer
 * and never works it out from a role string.
 *
 * Editing an approved template returns it to draft, and any event routed to it
 * becomes unrouted. The approval was of *the wording*, and the wording changed.
 *
 * `P-404` — each template also carries its email identity: the Academy's
 * unified frame, or one of the five وصل stages. That is the header and footer,
 * not the wording, so changing only the identity keeps the approval.
 */

type Phase = 'loading' | 'error' | 'ready';

const EMPTY_INPUT: TemplateInput = {
  code: '',
  subjectAr: '',
  subjectEn: '',
  bodyAr: '',
  bodyEn: '',
  brandStage: null,
};

/** The Select's value for the Academy's unified frame (a `null` stage). */
const UNIFIED = 'unified' as const;

function isBrandStage(value: string): value is EmailBrandStage {
  return (EMAIL_BRAND_STAGES as readonly string[]).includes(value);
}

export default function NotificationTemplatesPage() {
  const { locale } = useLocale();
  const content = useMemo(() => getNotificationsContent(locale), [locale]);
  const copy = content.templates;
  const service = getNotificationService();

  const [phase, setPhase] = useState<Phase>('loading');
  const [loadError, setLoadError] = useState<ExpertHubApiError | null>(null);
  const [matrix, setMatrix] = useState<NotificationMatrixDto | null>(null);
  const [editing, setEditing] = useState<{ id: string | null } | null>(null);
  const [input, setInput] = useState<TemplateInput>(EMPTY_INPUT);
  const [issues, setIssues] = useState<readonly TemplateValidationCode[]>([]);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const loadedOnce = useRef(false);

  useEffect(() => {
    document.title = copy.documentTitle;
  }, [copy.documentTitle]);

  useEffect(() => {
    let cancelled = false;
    setPhase('loading');
    void service.getMatrix().then((result) => {
      if (cancelled) {
        return;
      }
      if (!result.ok) {
        setLoadError(result.error);
        setPhase('error');
        return;
      }
      setMatrix(result.value);
      setPhase('ready');
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  useEffect(() => {
    if (phase === 'ready' && !loadedOnce.current) {
      loadedOnce.current = true;
      document.getElementById('eh-templates-title')?.focus();
    }
  }, [phase]);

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

  // A load failure keeps the hero and the area tabs, like the other three
  // screens of the area.
  if (phase === 'error' || matrix == null) {
    return (
      <WorkspacePage labelledBy="eh-templates-title">
        <PageHead tone="brand" titleId="eh-templates-title" title={copy.title} lead={copy.intro} />
        <NotificationsAreaNav content={content} current="templates" />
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

  const served = matrix;
  const hasTemplates = served.templates.length > 0;
  const dates = dateFormatter(locale, {
    dateStyle: 'medium',
  });

  const openEditor = (templateId: string | null) => {
    const existing = served.templates.find((template) => template.templateId === templateId);
    setIssues([]);
    setEditing({ id: templateId });
    setInput(
      existing == null
        ? EMPTY_INPUT
        : {
            code: existing.code,
            subjectAr: existing.subjectAr,
            subjectEn: existing.subjectEn,
            bodyAr: existing.bodyAr,
            bodyEn: existing.bodyEn,
            brandStage: existing.brandStage,
          }
    );
  };

  const save = () => {
    // `BR-0701` on the way in — both languages, complete.
    const found = validateTemplate(input, matrix.knownPlaceholders);
    setIssues(found);
    if (found.length > 0) {
      return;
    }
    setFailed(false);
    void service.saveTemplate(editing?.id ?? null, input).then((result) => {
      if (!result.ok) {
        setFailed(true);
        return;
      }
      setMatrix(result.value);
      setEditing(null);
      setInput(EMPTY_INPUT);
    });
  };

  const approve = (templateId: string) => {
    setFailed(false);
    void service.approveTemplate(templateId).then((result) => {
      if (result.ok) {
        setMatrix(result.value);
      } else {
        setFailed(true);
      }
    });
  };

  const errorFor = (code: TemplateValidationCode, message: string) =>
    issues.includes(code) ? message : undefined;

  const newTemplateButton = (onColor: boolean) => (
    <Button
      variant="primary"
      size="md"
      onColor={onColor}
      iconStart={<Icon name="add-01" size="sm" tone="inherit" decorative />}
      onClick={() => openEditor(null)}
    >
      {copy.newTemplate}
    </Button>
  );

  return (
    <WorkspacePage labelledBy="eh-templates-title">
      <PageHead
        tone="brand"
        titleId="eh-templates-title"
        title={copy.title}
        lead={copy.intro}
        actions={
          // While the list is empty, the empty card carries the one way in.
          served.canManageTemplates && editing == null && hasTemplates
            ? newTemplateButton(true)
            : undefined
        }
      />
      <NotificationsAreaNav content={content} current="templates" />

      {failed && (
        <Alert tone="error" surface="tinted" role="alert">
          {content.errors.actionFailed}
        </Alert>
      )}

      <NoteList
        label={copy.notesLabel}
        notes={[
          { id: 'admin-only', icon: 'information-circle', text: copy.adminOnlyNote },
          { id: 'bilingual', icon: 'note-done', text: copy.bilingualNote },
          { id: 'brand', icon: 'information-circle', text: copy.brandNote },
        ]}
      />

      {/* `BR-0704` — server-decided, and stated rather than silently disabling. */}
      {!served.canManageTemplates && (
        <Alert tone="info" surface="tinted" role="note">
          {copy.readOnlyNotice}
        </Alert>
      )}

      <div className={styles.split} data-open={editing != null || undefined}>
        <Panel label={content.nav.templates} flush={hasTemplates}>
          {!hasTemplates ? (
            <EmptyState
              icon={<Icon name="note-01" size="featured" tone="neutral" />}
              title={copy.empty}
              action={served.canManageTemplates ? newTemplateButton(false) : undefined}
            />
          ) : (
            <ul className={styles.consoleRows}>
              {served.templates.map((template) => (
                <li
                  key={template.templateId}
                  className={styles.templateRow}
                  data-selected={editing?.id === template.templateId || undefined}
                >
                  {/* One template, two languages — the tile says so at a glance. */}
                  <span className={styles.fileTile} aria-hidden="true">
                    <Icon name="note-01" size="sm" tone="inherit" decorative />
                    <span className={styles.fileTileText}>{copy.bilingualMark}</span>
                  </span>
                  <div className={styles.templateText}>
                    <Typography as="h2" variant="text-sm" weight="bold">
                      <bdi className={styles.code}>{template.code}</bdi>
                    </Typography>
                    {/* One subject, the Arabic one (P-395, as designed); the
                        English subject is on the edit view, and `BR-0701`
                        still approves the two together. */}
                    <Typography as="p" variant="text-sm" lang="ar" dir="rtl">
                      {template.subjectAr}
                    </Typography>
                    <p className={styles.metaLine}>
                      <Icon name="task-edit-01" size="sm" tone="inherit" decorative />
                      {copy.versionLine(
                        template.version,
                        template.updatedByName,
                        dates.format(new Date(template.updatedAt))
                      )}
                    </p>
                  </div>
                  <div className={styles.rowTags}>
                    <Tag variant={template.status === 'approved' ? 'success' : 'warning'} size="sm">
                      {copy.statuses[template.status]}
                    </Tag>
                    {template.brandStage != null && (
                      <Tag variant="information" size="sm">
                        {copy.brandOptions[template.brandStage]}
                      </Tag>
                    )}
                  </div>
                  {served.canManageTemplates && (
                    <div className={styles.rowActions}>
                      {/* Short visible words; the name carries the code. */}
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={copy.edit(template.code)}
                        onClick={() => openEditor(template.templateId)}
                      >
                        {copy.editShort}
                      </Button>
                      {template.status === 'draft' && (
                        <Button
                          variant="primary"
                          size="sm"
                          aria-label={copy.approve(template.code)}
                          onClick={() => approve(template.templateId)}
                        >
                          {copy.approveShort}
                        </Button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {editing != null && (
          <Panel
            title={copy.editorHeading}
            titleId="eh-template-editor"
            icon="note-edit"
            footer={
              <div className={styles.actions}>
                <Button variant="primary" size="md" onClick={save}>
                  {copy.save}
                </Button>
                <Button variant="tertiary" size="md" onClick={() => setEditing(null)}>
                  {copy.cancel}
                </Button>
              </div>
            }
          >
            <div className={styles.editor}>
              <TextInput
                label={copy.codeLabel}
                value={input.code}
                onChange={(event) => setInput({ ...input, code: event.target.value })}
                errorText={errorFor('code-required', content.errors.codeRequired)}
              />
              <Select
                label={copy.brandLabel}
                helperText={copy.brandHelp}
                value={input.brandStage ?? UNIFIED}
                options={[UNIFIED, ...EMAIL_BRAND_STAGES].map((value) => ({
                  value,
                  label: copy.brandOptions[value],
                }))}
                onValueChange={(value) =>
                  setInput({ ...input, brandStage: isBrandStage(value) ? value : null })
                }
              />
              {/* One group per language, the same fields in each, because
                  `BR-0701` approves them together. */}
              <fieldset className={styles.langGroup}>
                <legend className={styles.langLegend}>
                  <Tag variant="neutral" size="sm">
                    {copy.arabicGroup}
                  </Tag>
                </legend>
                <TextInput
                  label={copy.subjectArLabel}
                  value={input.subjectAr}
                  onChange={(event) => setInput({ ...input, subjectAr: event.target.value })}
                  errorText={errorFor('subject-ar-required', content.errors.subjectArRequired)}
                />
                <Textarea
                  label={copy.bodyArLabel}
                  rows={4}
                  value={input.bodyAr}
                  onChange={(event) => setInput({ ...input, bodyAr: event.target.value })}
                  errorText={
                    errorFor('body-ar-required', content.errors.bodyArRequired) ??
                    errorFor('unknown-placeholder', content.errors.unknownPlaceholder)
                  }
                />
              </fieldset>
              <fieldset className={styles.langGroup}>
                <legend className={styles.langLegend}>
                  <Tag variant="neutral" size="sm">
                    {copy.englishGroup}
                  </Tag>
                </legend>
                <TextInput
                  label={copy.subjectEnLabel}
                  value={input.subjectEn}
                  onChange={(event) => setInput({ ...input, subjectEn: event.target.value })}
                  errorText={errorFor('subject-en-required', content.errors.subjectEnRequired)}
                />
                <Textarea
                  label={copy.bodyEnLabel}
                  rows={4}
                  value={input.bodyEn}
                  onChange={(event) => setInput({ ...input, bodyEn: event.target.value })}
                  errorText={errorFor('body-en-required', content.errors.bodyEnRequired)}
                />
              </fieldset>
              {/* The placeholders apply to both languages, so the help sits
                  under both groups rather than under one field. */}
              <p className={styles.metaLine}>
                <Icon name="information-circle" size="sm" tone="inherit" decorative />
                {copy.placeholderHelp(served.knownPlaceholders.join(locale === 'ar' ? '، ' : ', '))}
              </p>
            </div>
          </Panel>
        )}
      </div>
    </WorkspacePage>
  );
}
