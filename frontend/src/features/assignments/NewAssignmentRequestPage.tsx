import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, DatePicker, FileUploader } from '@ds/composite';
import type { UploadedFile } from '@ds/composite';
import {
  Button,
  Icon,
  NumberInput,
  Select,
  Tag,
  TextInput,
  Textarea,
  Typography,
} from '@ds/primitives';
import { Breadcrumbs } from '@ds/shell';
import { useLocale } from '@i18n/LocaleProvider';
import { expertHubPaths } from '../../app/router/paths';
import type { ExpertHubApiError } from '../../shared/services/apiClient';
import { SPECIALIZATION_DOMAIN_OPTIONS } from '../../shared/content/specializationDomains';
import type { AssignmentRequestSummaryDto } from './assignment.types';
import {
  BROCHURE_FORMATS,
  CENTRE_REQUEST_TYPES,
  acceptsDescriptionForBrochure,
  CONSULTATION_TYPES,
  LANGUAGES,
  MAX_LISTED_DAYS,
  PERIODS,
  TRAINEE_LEVELS,
  brochureFileIssue,
  clientRequired,
  deliveryModesFor,
  formFor,
  hasClientField,
  isPlanDriven,
  isProgramLike,
  nomineesOf,
  serviceChoicesFor,
  serviceTypeFor,
  validateCentreRequest,
  type CentreRequestType,
  type CentreRequestValidationCode,
  type CreateCentreRequestInput,
} from './centreRequestForm.types';
import {
  getAssignmentService,
  type FastLinkDto,
  type FastPulledFieldsDto,
  type RequestLookupOptionDto,
  type UploadedAttachmentDto,
} from './assignmentService';
import { FastPlanPicker } from './FastPlanPicker';
import { getAssignmentsContent } from './assignments.content';
import { WorkspacePage } from '../../shared/workspace/WorkspacePage';
import { PageHead } from '../../shared/workspace/PageHead';
import { Panel } from '../../shared/workspace/Panel';
import { IconTile } from '../../shared/workspace/IconTile';
import { SystemMessage } from '../../shared/components/SystemMessage';
import {
  ApplicationErrorSummary,
  type ErrorSummaryItem,
} from '../applications/components/ApplicationErrorSummary';
import styles from './NewAssignmentRequestPage.module.css';
import { numberFormatter } from '../../shared/formatting';

/**
 * EH-INT-09 — the centre request form, per Notion «Assignment Matrix»:
 *
 * - **الخيارات الرئيسية first**: centre, request type, requester.
 * - **The request type opens its form** — ten types, six forms, each with its
 *   own fields, labels, order, mandatory fields and option lists
 *   (`centreRequestForm.types.ts`, mirrored from the API's matrix).
 * - **Forms 1–2 can link a FAST plan** (RUN-030, `FastPlanPicker`): the plan's
 *   data is pulled from FAST and locked; what FAST cannot answer, and every
 *   other form, is entered by hand. Nothing here creates a programme or plan
 *   in FAST (J-16/F2/AC-3), and the page says so.
 *
 * - **The headcount is real** — the request says how many experts it needs, and
 *   the centre may name up to that many (one card per named expert). Each named
 *   expert fills one slot; the rest go to J-17 matching. Naming nobody is still
 *   valid and still goes to matching, exactly as before.
 *
 * The served lookups (centre / requester / named person) come from the API.
 *
 * The brochure is **uploaded when chosen** (`POST internal/attachments`) and the
 * request carries the stored document's id — never a file name on its own.
 */

type Phase = 'form' | 'submitted';

/** UAT `BUG-080` — one new trainer being named by their CV, as the page holds it. */
interface ProspectDraft {
  readonly key: number;
  readonly fullName: string;
  readonly email: string;
  readonly mobile: string;
  /** The stored CV's id; `''` until the upload succeeds. */
  readonly cvAttachmentId: string;
  readonly file: UploadedFile | null;
}

/** «عدد الأيام» — 1…8 and «أخرى». */
const DAYS_OTHER = 'other';

function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** RUN-030 — the form values a pulled FAST plan supplies (null fields stay manual). */
function valuesFromFast(fields: FastPulledFieldsDto): Record<string, string> {
  const pulled: Record<string, string | null> = {
    programName: fields.programName,
    daysCount:
      fields.daysCountOther === true
        ? DAYS_OTHER
        : fields.daysCount == null
          ? null
          : String(fields.daysCount),
    dateFrom: fields.dateFrom,
    dateTo: fields.dateTo,
    period: fields.period,
    deliveryMechanism: fields.deliveryMechanism,
    city: fields.city,
    language: fields.language,
    traineeLevel: fields.traineeLevel,
    clientName: fields.clientName,
  };
  return Object.fromEntries(
    Object.entries(pulled).filter((entry): entry is [string, string] => entry[1] != null)
  );
}

/**
 * The wrapper id the error summary links to for a validation code. Codes that
 * share a control land on it: both date rules on the first date, both
 * named-expert rules on the expert block.
 */
function fieldId(code: CentreRequestValidationCode): string {
  const target =
    code === 'dates-order'
      ? 'dates-required'
      : code === 'duplicate-nominee'
        ? 'nominees-exceed-headcount'
        : code === 'brochure-or-description-required'
          ? 'attachment-required'
          : code;
  return `eh-field-assignment-${target}`;
}

function parseIsoDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match == null ? null : new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export default function NewAssignmentRequestPage() {
  const { locale } = useLocale();
  const content = useMemo(() => getAssignmentsContent(locale), [locale]);
  const copy = content.form;
  const service = getAssignmentService();

  const [phase, setPhase] = useState<Phase>('form');
  const [centres, setCentres] = useState<readonly RequestLookupOptionDto[]>([]);
  const [employees, setEmployees] = useState<readonly RequestLookupOptionDto[]>([]);
  const [nominees, setNominees] = useState<readonly RequestLookupOptionDto[]>([]);

  const [centreId, setCentreId] = useState('');
  const [requestType, setRequestType] = useState<CentreRequestType | ''>('');
  /** «الفئة المطلوبة» — chosen only for a type routed to several categories; else implied. */
  const [serviceType, setServiceType] = useState('');
  const [responsible, setResponsible] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  /** «العدد المطلوب» — 1 when the field is cleared (the model's default). */
  const [headcount, setHeadcount] = useState<number | undefined>(1);
  /**
   * One picker row per named expert. `''` is a row opened but not yet chosen,
   * so the card count and the list of named ids are not the same thing.
   */
  const [nomineeRows, setNomineeRows] = useState<readonly string[]>([]);
  /** UAT `BUG-080` — new trainers named by their CV (the second way to name). */
  const [prospects, setProspects] = useState<readonly ProspectDraft[]>([]);
  const prospectKey = useRef(0);
  /** What the uploader shows, and — once stored — what the server returned. */
  const [brochureFile, setBrochureFile] = useState<UploadedFile | null>(null);
  const [brochure, setBrochure] = useState<UploadedAttachmentDto | null>(null);
  /** Each choice supersedes the last; a late answer for an older one is dropped. */
  const uploadAttempt = useRef(0);
  const [issues, setIssues] = useState<readonly CentreRequestValidationCode[]>([]);
  const [busy, setBusy] = useState(false);
  const [submitFailed, setSubmitFailed] = useState(false);
  /** The server's own verdict on the named experts — the authoritative backstop. */
  const [nomineeRefusal, setNomineeRefusal] = useState<string | null>(null);
  const [created, setCreated] = useState<AssignmentRequestSummaryDto | null>(null);
  /** RUN-030 — the FAST plan the request is linked to; its values are locked. */
  const [fastPlan, setFastPlan] = useState<FastLinkDto | null>(null);
  /** P-362 — the Training API is configured here, so forms 1–2 must link a plan. */
  const [fastConfigured, setFastConfigured] = useState(false);
  /** The server's refusal of the linked plan (closed meanwhile, or FAST down). */
  const [fastRefusal, setFastRefusal] = useState<string | null>(null);
  const pulledValues = fastPlan == null ? {} : valuesFromFast(fastPlan.fields);
  const locked = (key: string) => key in pulledValues;
  const linkFastPlan = (prefill: FastLinkDto | null) => {
    setFastPlan(prefill);
    setFastRefusal(null);
    if (prefill != null) {
      setValues((current) => ({ ...current, ...valuesFromFast(prefill.fields) }));
    }
  };

  /* Focus follows the row that was added, or what is left after a removal. */
  const nomineeRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const addNomineeRef = useRef<HTMLButtonElement>(null);
  const nomineeFocus = useRef<number | 'add' | null>(null);

  useEffect(() => {
    document.title = copy.documentTitle;
  }, [copy.documentTitle]);

  useEffect(() => {
    document.getElementById('eh-new-assignment-title')?.focus();
  }, []);

  useEffect(() => {
    const target = nomineeFocus.current;
    if (target == null) {
      return;
    }
    nomineeFocus.current = null;
    (target === 'add' ? addNomineeRef.current : nomineeRefs.current[target])?.focus();
  }, [nomineeRows]);

  useEffect(() => {
    let active = true;
    void Promise.all([service.listCentres(), service.listResponsibleEmployees()]).then(
      ([centreResult, employeeResult]) => {
        if (!active) {
          return;
        }
        if (centreResult.ok) {
          setCentres(centreResult.value);
        }
        if (employeeResult.ok) {
          setEmployees(employeeResult.value);
        }
      }
    );
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (key: string, value: string) =>
    setValues((current) => ({ ...current, [key]: value }));

  // P-351 — a centre coordinator is served only their own centre and only
  // themselves as requester: a single served option is THE value, shown
  // read-only, so the form takes the centre and the user from who is asking.
  const lockedCentre = centres.length === 1 ? centres[0].value : null;
  const lockedRequester = employees.length === 1 ? employees[0].value : null;
  const effectiveCentre = lockedCentre ?? centreId;
  const effectiveResponsible = lockedRequester ?? responsible;

  const lookupLabel = (option: RequestLookupOptionDto) =>
    locale === 'en' ? option.labelEn : option.labelAr;

  const form = requestType === '' ? null : formFor(requestType);
  const serviceChoices = requestType === '' ? [] : serviceChoicesFor(requestType);
  const requestService = requestType === '' ? null : serviceTypeFor(requestType, serviceType);

  // J-16/F5/AC-1 — the named-person list is the people approved for THIS
  // request's service, so it follows the request type.
  useEffect(() => {
    if (requestService == null) {
      setNominees([]);
      return undefined;
    }
    let active = true;
    void service.listNomineeOptions(requestService).then((result) => {
      if (active) {
        const options = result.ok ? result.value : [];
        setNominees(options);
        // A name that is not approved for the new service is no longer a
        // choice; the row it sat in stays, empty, for another pick.
        setNomineeRows((rows) =>
          rows.map((id) => (options.some((option) => option.value === id) ? id : ''))
        );
      }
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestService]);
  /* The named experts, ignoring rows still waiting for a pick. */
  const namedNominees = nomineesOf({ specificNominees: nomineeRows });
  const requiredHeadcount = headcount ?? 1;
  const atNomineeLimit = nomineeRows.length >= requiredHeadcount;

  const setNominee = (index: number, value: string) => {
    // The picked row turns into its read-only line; focus stays on that row.
    nomineeFocus.current = index;
    setNomineeRows((rows) => rows.map((id, position) => (position === index ? value : id)));
    setNomineeRefusal(null);
  };

  const addNominee = () => {
    nomineeFocus.current = nomineeRows.length;
    setNomineeRows((rows) => [...rows, '']);
  };

  const updateProspect = (key: number, patch: Partial<Omit<ProspectDraft, 'key'>>) =>
    setProspects((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  const addProspect = () => {
    prospectKey.current += 1;
    const key = prospectKey.current;
    setProspects((rows) => [
      ...rows,
      { key, fullName: '', email: '', mobile: '', cvAttachmentId: '', file: null },
    ]);
  };

  const removeProspect = (key: number) =>
    setProspects((rows) => rows.filter((row) => row.key !== key));

  /** The CV is stored when chosen, like the brochure; the request carries its id. */
  const selectProspectCv = (key: number, files: File[]) => {
    const file = files[0];
    if (file == null) {
      return;
    }
    const id = `prospect-cv-${key}`;
    const issue = brochureFileIssue(file);
    if (issue != null) {
      updateProspect(key, {
        cvAttachmentId: '',
        file: {
          id,
          name: file.name,
          status: 'error',
          errorMessage: issue === 'format' ? copy.upload.formatError : copy.upload.sizeError,
        },
      });
      return;
    }
    updateProspect(key, { cvAttachmentId: '', file: { id, name: file.name, status: 'uploading' } });
    void service.uploadProspectiveCv(file).then((result) => {
      updateProspect(
        key,
        result.ok
          ? {
              cvAttachmentId: result.value.attachmentId,
              file: { id, name: result.value.fileName, status: 'success' },
            }
          : {
              cvAttachmentId: '',
              file: {
                id,
                name: file.name,
                status: 'error',
                errorMessage: uploadErrorFor(result.error),
              },
            }
      );
    });
  };

  const removeNominee = (index: number) => {
    // Land on the row that takes this one's place, or on «+ إضافة خبير» when
    // the list empties — never on nothing.
    nomineeFocus.current = nomineeRows.length > 1 ? Math.max(0, index - 1) : 'add';
    setNomineeRows((rows) => rows.filter((_id, position) => position !== index));
    setNomineeRefusal(null);
  };

  const programLike = requestType !== '' && isProgramLike(requestType);
  /** UAT `BUG-079` — forms 2–3: the brochure OR a written description. */
  const describable = requestType !== '' && acceptsDescriptionForBrochure(requestType);
  const consultation = form === 'consultation';
  const withClient = requestType !== '' && hasClientField(requestType);
  const digits = numberFormatter(locale);

  /* Each form's own wording (Notion «Assignment Matrix»). */
  const contentForm = form === 'content-development' || form === 'question-writing';
  const nameLabel =
    form === 'event'
      ? copy.fields.eventName
      : form === 'content-development'
        ? copy.fields.contentTitle
        : form === 'question-writing'
          ? copy.fields.testName
          : copy.fields.programName;
  const [dateFromLabel, dateToLabel] = consultation
    ? [copy.fields.consultationDateFrom, copy.fields.consultationDateTo]
    : contentForm
      ? [copy.fields.requiredDateFrom, copy.fields.requiredDateTo]
      : [copy.fields.dateFrom, copy.fields.dateTo];
  const languageLabel = consultation
    ? copy.fields.consultationLanguage
    : contentForm
      ? copy.fields.contentLanguage
      : copy.fields.trainingLanguage;
  const nomineeLabel = consultation
    ? copy.fields.specificConsultant
    : contentForm
      ? copy.fields.specificPerson
      : copy.fields.specificNominee;
  const attachmentLabel = consultation
    ? copy.fields.attachments
    : form === 'question-writing'
      ? copy.fields.material
      : contentForm
        ? copy.fields.briefBrochure
        : copy.fields.brochure;

  const buildInput = (): Partial<CreateCentreRequestInput> => ({
    centreId: effectiveCentre,
    requestType: requestType === '' ? undefined : requestType,
    serviceType: requestService ?? undefined,
    responsibleEmployee: effectiveResponsible,
    programName: values.programName,
    daysCount:
      values.daysCount == null || values.daysCount === '' || values.daysCount === DAYS_OTHER
        ? undefined
        : Number(values.daysCount),
    daysCountOther: values.daysCount === DAYS_OTHER ? true : undefined,
    dateFrom: values.dateFrom,
    dateTo: values.dateTo,
    period: values.period,
    deliveryMechanism: values.deliveryMechanism,
    city: values.city,
    language: values.language,
    traineeLevel: values.traineeLevel,
    clientName: values.clientName,
    fastPlanId: fastPlan?.planId ?? null,
    fastProgramId: fastPlan?.programId ?? null,
    requiredHeadcount: headcount ?? 1,
    specificNominees: namedNominees,
    consultationTopic: values.consultationTopic,
    expectedHours:
      values.expectedHours == null || values.expectedHours === ''
        ? undefined
        : Number(values.expectedHours),
    consultationType: values.consultationType,
    beneficiary: values.beneficiary,
    specializationDomain: values.specializationDomain,
    attachmentId: brochure?.attachmentId ?? null,
    attachmentName: brochure?.fileName ?? null,
    // Only the types that accept it send it; a type switch leaves no stray text.
    requestDescription: describable ? values.requestDescription : undefined,
    notes: values.notes,
    prospectiveTrainers: prospects.map((prospect) => ({
      fullName: prospect.fullName,
      email: prospect.email.trim() === '' ? undefined : prospect.email,
      mobile: prospect.mobile.trim() === '' ? undefined : prospect.mobile,
      cvAttachmentId: prospect.cvAttachmentId,
    })),
  });

  const uploadErrorFor = (error: ExpertHubApiError) =>
    error.status === 422
      ? copy.upload.refused
      : error.status === 403
        ? copy.upload.forbidden
        : error.status === 400
          ? copy.upload.empty
          : copy.upload.failed;

  const selectBrochure = (files: File[]) => {
    const file = files[0];
    if (file == null) {
      return;
    }
    uploadAttempt.current += 1;
    const attempt = uploadAttempt.current;
    const id = `brochure-${attempt}`;
    setBrochure(null);
    const issue = brochureFileIssue(file);
    if (issue != null) {
      setBrochureFile({
        id,
        name: file.name,
        status: 'error',
        errorMessage: issue === 'format' ? copy.upload.formatError : copy.upload.sizeError,
      });
      return;
    }
    setBrochureFile({ id, name: file.name, status: 'uploading' });
    void service.uploadBrochure(file).then((result) => {
      if (attempt !== uploadAttempt.current) {
        return;
      }
      if (result.ok) {
        setBrochure(result.value);
        setBrochureFile({ id, name: result.value.fileName, status: 'success' });
      } else {
        setBrochureFile({
          id,
          name: file.name,
          status: 'error',
          errorMessage: uploadErrorFor(result.error),
        });
      }
    });
  };

  const removeBrochure = () => {
    uploadAttempt.current += 1;
    setBrochure(null);
    setBrochureFile(null);
  };

  /**
   * The RFC7807 `detail` codes the API answers with about the named experts.
   * `extensions.fields` / `extensions.trainerId` are not reachable here — the
   * shared api client keeps only `detail` — so the message is shown against
   * the expert block as a whole, not against one card.
   */
  const nomineeRefusalFor = (detail: string): string | undefined =>
    detail === 'nominee-not-eligible'
      ? copy.nomineeNotEligible
      : detail === 'duplicate-nominee'
        ? copy.errors['duplicate-nominee']
        : detail === 'nominees-exceed-headcount'
          ? copy.errors['nominees-exceed-headcount']
          : undefined;

  const submit = () => {
    const input = buildInput();
    const found = validateCentreRequest(input, {
      brochureFromFast: fastPlan?.hasProspectus,
      fastPlanRequired: fastConfigured,
    });
    setIssues(found);
    if (found.length > 0) {
      return;
    }
    setBusy(true);
    setSubmitFailed(false);
    setNomineeRefusal(null);
    setFastRefusal(null);
    void service.createRequest(input as CreateCentreRequestInput).then((result) => {
      setBusy(false);
      if (result.ok) {
        setCreated(result.value);
        setPhase('submitted');
      } else if (result.error.message === 'fast-plan-required') {
        setIssues(['fast-plan-required']);
      } else if (
        result.error.message === 'fast-plan-closed' ||
        result.error.message === 'fast-unavailable'
      ) {
        setFastRefusal(result.error.message);
      } else if (nomineeRefusalFor(result.error.message) != null) {
        // The server is the authority on the named experts, even where the
        // page already refuses the same thing.
        setNomineeRefusal(result.error.message);
      } else {
        setSubmitFailed(true);
      }
    });
  };

  const errorFor = (code: CentreRequestValidationCode) =>
    issues.includes(code) ? copy.errors[code] : undefined;
  const attachmentError =
    errorFor('attachment-required') ?? errorFor('brochure-or-description-required');

  const dateField = (key: 'dateFrom' | 'dateTo', label: string) => (
    // Both date codes land on the first date; the second has no target of its own.
    <div id={key === 'dateFrom' ? fieldId('dates-required') : undefined}>
      <DatePicker
        label={label}
        value={values[key] == null || values[key] === '' ? null : parseIsoDate(values[key])}
        onChange={(date) => set(key, toIsoDate(date))}
        disabled={locked(key)}
        locale={locale}
        requiredField
        errorText={errorFor('dates-required')}
        placeholder={locale === 'en' ? 'Select a date' : 'اختر تاريخًا'}
        todayLabel={locale === 'en' ? 'Today' : 'اليوم'}
        previousMonthLabel={locale === 'en' ? 'Previous month' : 'الشهر السابق'}
        nextMonthLabel={locale === 'en' ? 'Next month' : 'الشهر التالي'}
        yearDropdownLabel={locale === 'en' ? 'Select year' : 'اختر السنة'}
      />
    </div>
  );

  const selectField = (
    key: string,
    label: string,
    options: readonly { readonly value: string; readonly label: string }[],
    code: CentreRequestValidationCode
  ) => (
    <div id={fieldId(code)}>
      <Select
        label={label}
        options={[...options]}
        value={values[key] == null || values[key] === '' ? undefined : values[key]}
        onValueChange={(next) => set(key, next)}
        readOnly={locked(key)}
        requiredField
        errorText={errorFor(code)}
      />
    </div>
  );

  const optionsOf = <T extends string>(
    keys: readonly T[],
    labels: Readonly<Record<T, string>>
  ): readonly { readonly value: string; readonly label: string }[] =>
    keys.map((key) => ({ value: key, label: labels[key] }));

  const deliveryModeOptions =
    requestType === '' ? [] : optionsOf(deliveryModesFor(requestType), copy.options.deliveryModes);
  const languageField = selectField(
    'language',
    languageLabel,
    optionsOf(LANGUAGES, copy.options.languages),
    'language-required'
  );
  const locationField = (
    <div id={fieldId('city-required')}>
      <TextInput
        label={copy.fields.city}
        helperText={copy.cityHint}
        value={values.city ?? ''}
        onChange={(event) => set('city', event.target.value)}
        readOnly={locked('city')}
        requiredField
        errorText={errorFor('city-required')}
      />
    </div>
  );

  /* ── submitted ─────────────────────────────────────────────────────────── */
  if (phase === 'submitted' && created != null) {
    // AS-New-Success — one centred result card in place of the form.
    return (
      <SystemMessage
        titleId="eh-new-assignment-title"
        tone="success"
        title={copy.successTitle}
        body={copy.successBody(created.reference)}
        actions={
          <>
            <Button variant="secondary" size="lg" href={expertHubPaths.internalAssignments}>
              {copy.backToList}
            </Button>
            <Button
              variant="primary"
              size="lg"
              iconStart={<Icon name="add-01" size="sm" tone="inherit" decorative />}
              onClick={() => {
                setPhase('form');
                setCentreId('');
                setRequestType('');
                setServiceType('');
                setResponsible('');
                setValues({});
                setHeadcount(1);
                setNomineeRows([]);
                setProspects([]);
                setNomineeRefusal(null);
                linkFastPlan(null);
                removeBrochure();
                setCreated(null);
                setIssues([]);
              }}
            >
              {copy.createAnother}
            </Button>
          </>
        }
      >
        <Typography as="p" variant="text-md" color="muted">
          {copy.successNext}
        </Typography>
      </SystemMessage>
    );
  }

  /* AS-New-Errors — every refused field, linked; each link focuses its field. */
  const summaryItems: ErrorSummaryItem[] = issues.map((code) => ({
    targetId: fieldId(code),
    message: copy.errors[code],
  }));

  return (
    <WorkspacePage labelledBy="eh-new-assignment-title">
      <Breadcrumbs
        items={[
          { label: copy.breadcrumbList, href: expertHubPaths.internalAssignments },
          { label: copy.title },
        ]}
        label={copy.breadcrumbLabel}
      />

      <PageHead
        tone="brand"
        titleId="eh-new-assignment-title"
        title={copy.title}
        lead={copy.intro}
      />

      {/* One form card with its field groups; the footer carries the way back
          and the submit from the start (P-395) — a submit before a type is
          chosen names what is missing in the error summary. */}
      <Panel
        footer={
          <div className={styles.footer}>
            <Button variant="secondary" size="md" href={expertHubPaths.internalAssignments}>
              {copy.breadcrumbList}
            </Button>
            <Button
              variant="primary"
              size="md"
              disabled={
                busy ||
                brochureFile?.status === 'uploading' ||
                prospects.some((prospect) => prospect.file?.status === 'uploading')
              }
              onClick={submit}
            >
              {copy.submit}
            </Button>
          </div>
        }
      >
        {/* — الخيارات الرئيسية — */}
        <div className={styles.group} role="group" aria-labelledby="eh-new-assignment-main">
          <div className={styles.groupHead}>
            <IconTile icon="dashboard-square-01" />
            <h2 id="eh-new-assignment-main" className={styles.groupTitle}>
              {copy.mainHeading}
            </h2>
          </div>
          <div className={styles.groupBody}>
            <div className={styles.grid4}>
              <div id={fieldId('centre-required')}>
                <Select
                  label={copy.centreLabel}
                  options={centres.map((option) => ({
                    value: option.value,
                    label: lookupLabel(option),
                  }))}
                  value={effectiveCentre === '' ? undefined : effectiveCentre}
                  onValueChange={setCentreId}
                  readOnly={lockedCentre !== null}
                  requiredField
                  errorText={errorFor('centre-required')}
                />
              </div>
              <div id={fieldId('request-type-required')}>
                <Select
                  label={copy.requestTypeLabel}
                  options={CENTRE_REQUEST_TYPES.map((type) => ({
                    value: type,
                    label: copy.requestTypes[type],
                  }))}
                  value={requestType === '' ? undefined : requestType}
                  onValueChange={(next) => {
                    setRequestType(next as CentreRequestType);
                    setServiceType('');
                    setIssues([]);
                    linkFastPlan(null);
                  }}
                  requiredField
                  errorText={errorFor('request-type-required')}
                />
              </div>
              {/* «الفئة المطلوبة» (P-395) — always on the form: waiting for a
                  type, read-only where the type implies it, a choice where the
                  type is routed to several. */}
              <div id={fieldId('service-type-required')}>
                <Select
                  label={copy.serviceTypeLabel}
                  helperText={copy.serviceTypeHint}
                  options={serviceChoices.map((choice) => ({
                    value: choice,
                    label: copy.services[choice],
                  }))}
                  value={
                    serviceChoices.length === 1
                      ? serviceChoices[0]
                      : serviceType === ''
                        ? undefined
                        : serviceType
                  }
                  onValueChange={setServiceType}
                  disabled={requestType === ''}
                  readOnly={serviceChoices.length === 1}
                  requiredField
                  errorText={errorFor('service-type-required')}
                />
              </div>
              <div id={fieldId('responsible-required')}>
                <Select
                  label={copy.responsibleLabel}
                  helperText={copy.responsibleHint}
                  options={employees.map((option) => ({
                    value: option.value,
                    label: lookupLabel(option),
                  }))}
                  value={effectiveResponsible === '' ? undefined : effectiveResponsible}
                  onValueChange={setResponsible}
                  readOnly={lockedRequester !== null}
                  requiredField
                  errorText={errorFor('responsible-required')}
                />
              </div>
            </div>
          </div>
        </div>

        {requestType !== '' && (
          /* — بيانات البرنامج التدريبي — the type's own field set. */
          <div className={styles.group} role="group" aria-labelledby="eh-new-assignment-details">
            <div className={styles.groupHead}>
              <IconTile icon="presentation-01" />
              <h2 id="eh-new-assignment-details" className={styles.groupTitle}>
                {copy.detailsHeading}
              </h2>
            </div>
            <div className={styles.groupBody}>
              {/* RUN-030 / BUG-004 — forms 1–2 link a FAST plan (mandatory once
                  FAST is configured, P-362); form 4 may link a programme (P-363). */}
              {(isPlanDriven(requestType) || form === 'content-development') && (
                <div id={fieldId('fast-plan-required')}>
                  <FastPlanPicker
                    key={requestType}
                    copy={copy.fast}
                    locale={locale}
                    mode={isPlanDriven(requestType) ? 'plan' : 'programme'}
                    onLinked={linkFastPlan}
                    onConfigured={setFastConfigured}
                    errorText={errorFor('fast-plan-required')}
                  />
                </div>
              )}
              {/* AS-New-FastClosed — the server's refusal of the linked plan sits
                  right under the FAST box it is about. */}
              {fastRefusal != null && (
                <Alert tone="error" surface="tinted" role="alert">
                  {fastRefusal === 'fast-plan-closed' ? copy.fast.closed : copy.fast.failed}
                </Alert>
              )}

              {/* The form's fields, in the matrix's order, up to the attachment. */}
              {programLike && (
                <div className={styles.grid3}>
                  <div id={fieldId('program-name-required')}>
                    <TextInput
                      label={nameLabel}
                      value={values.programName ?? ''}
                      onChange={(event) => set('programName', event.target.value)}
                      readOnly={locked('programName')}
                      requiredField
                      errorText={errorFor('program-name-required')}
                    />
                  </div>
                  {selectField(
                    'daysCount',
                    copy.fields.daysCount,
                    [
                      ...Array.from({ length: MAX_LISTED_DAYS }, (_value, index) => ({
                        value: String(index + 1),
                        label: digits.format(index + 1),
                      })),
                      { value: DAYS_OTHER, label: copy.options.daysOther },
                    ],
                    'days-invalid'
                  )}
                  {dateField('dateFrom', dateFromLabel)}
                  {dateField('dateTo', dateToLabel)}
                  {selectField(
                    'period',
                    copy.fields.period,
                    optionsOf(PERIODS, copy.options.periods),
                    'period-required'
                  )}
                  {selectField(
                    'deliveryMechanism',
                    copy.fields.deliveryMechanism,
                    deliveryModeOptions,
                    'mechanism-required'
                  )}
                  {locationField}
                  {languageField}
                  {selectField(
                    'traineeLevel',
                    copy.fields.traineeLevel,
                    optionsOf(TRAINEE_LEVELS, copy.options.traineeLevels),
                    'trainee-level-required'
                  )}
                  {withClient && (
                    <div id={fieldId('client-required')}>
                      <TextInput
                        label={contentForm ? copy.fields.clientNameShort : copy.fields.clientName}
                        helperText={clientRequired(requestType) ? undefined : copy.optionalHint}
                        value={values.clientName ?? ''}
                        onChange={(event) => set('clientName', event.target.value)}
                        readOnly={locked('clientName')}
                        requiredField={clientRequired(requestType)}
                        errorText={errorFor('client-required')}
                      />
                    </div>
                  )}
                </div>
              )}

              {consultation && (
                <>
                  {/* AS-New-Consultation — topic and hours on their own row. */}
                  <div className={styles.grid2}>
                    <div id={fieldId('topic-required')}>
                      <TextInput
                        label={copy.fields.consultationTopic}
                        value={values.consultationTopic ?? ''}
                        onChange={(event) => set('consultationTopic', event.target.value)}
                        requiredField
                        errorText={errorFor('topic-required')}
                      />
                    </div>
                    <div id={fieldId('hours-invalid')}>
                      <NumberInput
                        label={copy.fields.expectedHours}
                        helperText={`${copy.optionalHint} ${copy.hoursHint}`}
                        value={
                          values.expectedHours === '' || values.expectedHours == null
                            ? undefined
                            : Number(values.expectedHours)
                        }
                        onValueChange={(next) =>
                          set('expectedHours', next == null ? '' : String(next))
                        }
                        min={1}
                        errorText={errorFor('hours-invalid')}
                      />
                    </div>
                  </div>
                  <div className={styles.grid3}>
                    {dateField('dateFrom', dateFromLabel)}
                    {dateField('dateTo', dateToLabel)}
                    {selectField(
                      'deliveryMechanism',
                      copy.fields.deliveryMechanism,
                      deliveryModeOptions,
                      'mechanism-required'
                    )}
                    {locationField}
                    {languageField}
                    {selectField(
                      'consultationType',
                      copy.fields.consultationType,
                      optionsOf(CONSULTATION_TYPES, copy.options.consultationTypes),
                      'consultation-type-required'
                    )}
                    <TextInput
                      label={copy.fields.beneficiary}
                      helperText={copy.optionalHint}
                      value={values.beneficiary ?? ''}
                      onChange={(event) => set('beneficiary', event.target.value)}
                    />
                  </div>
                </>
              )}

              {/* «النشرة التعريفية» (forms 1–5) / «المرفقات» (form 6) — mandatory;
                  on forms 2–3 a written «وصف الطلب» is enough instead (BUG-079). */}
              <div id={fieldId('attachment-required')} className={styles.stack}>
                {describable && (
                  <p className={styles.limitNote}>
                    <Icon name="information-circle" size="sm" tone="inherit" decorative />
                    {copy.briefOrDescriptionHint}
                  </p>
                )}
                <div className={describable ? styles.grid2 : styles.stack}>
                  <FileUploader
                    label={attachmentLabel}
                    hint={copy.upload.hint}
                    accept={BROCHURE_FORMATS.map((format) => `.${format}`).join(',')}
                    requiredField={fastPlan?.hasProspectus !== true && !describable}
                    files={brochureFile == null ? [] : [brochureFile]}
                    onFilesSelected={selectBrochure}
                    onRemove={removeBrochure}
                    browseLabel={copy.upload.browseLabel}
                    removeLabel={copy.upload.removeLabel}
                  />
                  {describable && (
                    <Textarea
                      label={copy.fields.requestDescription}
                      value={values.requestDescription ?? ''}
                      onChange={(event) => set('requestDescription', event.target.value)}
                    />
                  )}
                </div>
                {attachmentError != null && (
                  <Alert tone="error" surface="tinted" role="alert">
                    {attachmentError}
                  </Alert>
                )}
              </div>

              <div className={styles.grid2}>
                {/* «مجال التخصص» — the existing 147-value list (Notion's
                    Sector → Job Family cascade waits on an approved
                    mapping to FAST's sectors and job families). */}
                <div id={fieldId('domain-required')}>
                  <Select
                    label={copy.fields.specializationDomain}
                    /* UAT `BUG-078` — ~150 values: typing narrows the list. */
                    searchable
                    noOptionsText={copy.domainNoMatches}
                    options={SPECIALIZATION_DOMAIN_OPTIONS.map((option) => ({
                      value: option.value,
                      label: locale === 'en' ? option.labelEn : option.labelAr,
                    }))}
                    value={
                      values.specializationDomain == null || values.specializationDomain === ''
                        ? undefined
                        : values.specializationDomain
                    }
                    onValueChange={(next) => set('specializationDomain', next)}
                    requiredField
                    errorText={errorFor('domain-required')}
                  />
                </div>

                {/* J-16/F4 — the request's real headcount. No approved maximum. */}
                <div id={fieldId('headcount-invalid')}>
                  <NumberInput
                    label={copy.fields.requiredHeadcount}
                    helperText={copy.headcountHint}
                    value={headcount}
                    onValueChange={setHeadcount}
                    min={1}
                    requiredField
                    errorText={errorFor('headcount-invalid')}
                    incrementLabel={locale === 'en' ? 'Increase' : 'زيادة'}
                    decrementLabel={locale === 'en' ? 'Decrease' : 'إنقاص'}
                  />
                </div>
              </div>

              {/* «إضافة خبراء محددين» — optional, up to the headcount. Each named
                  expert takes one slot; the rest go to J-17 matching. */}
              <section
                id={fieldId('nominees-exceed-headcount')}
                className={styles.nominees}
                aria-labelledby="eh-new-assignment-nominees"
              >
                <div className={styles.nomineesHead}>
                  <IconTile icon="co-present" />
                  <div className={styles.nomineesText}>
                    <Typography
                      as="h3"
                      id="eh-new-assignment-nominees"
                      variant="text-md"
                      weight="bold"
                    >
                      {nomineeLabel}
                    </Typography>
                    <Typography as="p" variant="text-xs" color="muted">
                      {`${copy.optionalHint} ${copy.nomineeHint}`}
                    </Typography>
                  </div>
                  <span className={styles.nomineeCount}>
                    <Tag variant={atNomineeLimit ? 'success' : 'neutral'} size="sm" rounded>
                      {/* Polite: the count changes as experts are named. */}
                      <span role="status">
                        {copy.nomineeCount(namedNominees.length, requiredHeadcount)}
                      </span>
                    </Tag>
                  </span>
                </div>

                {nomineeRows.length > 0 && (
                  <ol className={styles.nomineeList}>
                    {nomineeRows.map((id, index) => {
                      const chosen = nominees.find((option) => option.value === id);
                      return (
                        <li key={index}>
                          <div
                            role="group"
                            aria-label={copy.nomineeSlot(index + 1)}
                            className={styles.nomineeRow}
                          >
                            <span className={styles.slotNumber} aria-hidden="true">
                              {digits.format(index + 1)}
                            </span>
                            <div className={styles.nomineeBody}>
                              {/* AS-New-Nominees (P-395) — a named expert reads as
                                  a numbered line; changing one is remove + add. */}
                              {chosen != null ? (
                                <div className={styles.nomineeWho}>
                                  <h4 className={styles.nomineeName}>{lookupLabel(chosen)}</h4>
                                  <span className={styles.nomineeRef}>
                                    {copy.nomineeReference(chosen.value)}
                                  </span>
                                </div>
                              ) : (
                                <Select
                                  label={copy.nomineeSlot(index + 1)}
                                  /* Duplicate prevention: a name taken by another
                                   row is not offered again here. */
                                  options={nominees
                                    .filter(
                                      (option) =>
                                        option.value === id || !nomineeRows.includes(option.value)
                                    )
                                    .map((option) => ({
                                      value: option.value,
                                      label: lookupLabel(option),
                                    }))}
                                  value={id === '' ? undefined : id}
                                  onValueChange={(next) => setNominee(index, next)}
                                  ref={(node) => {
                                    nomineeRefs.current[index] = node;
                                  }}
                                />
                              )}
                            </div>
                            {/* Danger-ghost waits for a DS variant (G3). */}
                            <Button
                              variant="tertiary"
                              size="sm"
                              iconStart={
                                <Icon name="delete-02" size="sm" tone="inherit" decorative />
                              }
                              onClick={() => removeNominee(index)}
                              ref={(node) => {
                                if (chosen != null) {
                                  nomineeRefs.current[index] = node;
                                }
                              }}
                            >
                              {copy.nomineeRemove(index + 1)}
                            </Button>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}

                {(errorFor('nominees-exceed-headcount') != null ||
                  errorFor('duplicate-nominee') != null ||
                  nomineeRefusal != null) && (
                  <Alert tone="error" surface="tinted" role="alert">
                    {nomineeRefusal != null
                      ? nomineeRefusalFor(nomineeRefusal)
                      : (errorFor('duplicate-nominee') ?? errorFor('nominees-exceed-headcount'))}
                  </Alert>
                )}

                <div className={styles.actions}>
                  <Button
                    variant="secondary"
                    size="md"
                    ref={addNomineeRef}
                    disabled={atNomineeLimit}
                    iconStart={<Icon name="add-01" size="sm" tone="inherit" decorative />}
                    onClick={addNominee}
                  >
                    {copy.addNominee}
                  </Button>
                </div>
                {atNomineeLimit && (
                  <p className={styles.limitNote}>
                    <Icon name="information-circle" size="sm" tone="inherit" decorative />
                    {copy.nomineeLimit(requiredHeadcount)}
                  </p>
                )}
              </section>

              {/* UAT `BUG-080` — «إرفاق السيرة الذاتية لمدرب جديد»: the second way
                  to name someone, for a trainer not yet accredited. The team is
                  told and contacts them; the slots still go to matching. */}
              <section
                id={fieldId('prospective-incomplete')}
                className={styles.nominees}
                aria-labelledby="eh-new-assignment-prospective"
              >
                <div className={styles.nomineesHead}>
                  <IconTile icon="note-01" />
                  <div className={styles.nomineesText}>
                    <Typography
                      as="h3"
                      id="eh-new-assignment-prospective"
                      variant="text-md"
                      weight="bold"
                    >
                      {copy.prospective.heading}
                    </Typography>
                    <Typography as="p" variant="text-xs" color="muted">
                      {`${copy.optionalHint} ${copy.prospective.hint}`}
                    </Typography>
                  </div>
                </div>

                {prospects.length > 0 && (
                  <ol className={styles.nomineeList}>
                    {prospects.map((prospect, index) => (
                      <li key={prospect.key}>
                        <div
                          role="group"
                          aria-label={copy.prospective.card(index + 1)}
                          className={styles.nomineeRow}
                        >
                          <span className={styles.slotNumber} aria-hidden="true">
                            {digits.format(index + 1)}
                          </span>
                          <div className={styles.nomineeBody}>
                            <div className={styles.grid3}>
                              <TextInput
                                label={copy.prospective.fullName}
                                value={prospect.fullName}
                                onChange={(event) =>
                                  updateProspect(prospect.key, { fullName: event.target.value })
                                }
                                requiredField
                              />
                              <TextInput
                                label={copy.prospective.email}
                                type="email"
                                value={prospect.email}
                                onChange={(event) =>
                                  updateProspect(prospect.key, { email: event.target.value })
                                }
                              />
                              <TextInput
                                label={copy.prospective.mobile}
                                type="tel"
                                value={prospect.mobile}
                                onChange={(event) =>
                                  updateProspect(prospect.key, { mobile: event.target.value })
                                }
                              />
                            </div>
                            <Typography as="p" variant="text-xs" color="muted">
                              {copy.prospective.contactHint}
                            </Typography>
                            <FileUploader
                              label={copy.prospective.cv}
                              hint={copy.upload.hint}
                              accept={BROCHURE_FORMATS.map((format) => `.${format}`).join(',')}
                              requiredField
                              files={prospect.file == null ? [] : [prospect.file]}
                              onFilesSelected={(files) => selectProspectCv(prospect.key, files)}
                              onRemove={() =>
                                updateProspect(prospect.key, { cvAttachmentId: '', file: null })
                              }
                              browseLabel={copy.upload.browseLabel}
                              removeLabel={copy.upload.removeLabel}
                            />
                          </div>
                          <Button
                            variant="tertiary"
                            size="sm"
                            iconStart={
                              <Icon name="delete-02" size="sm" tone="inherit" decorative />
                            }
                            onClick={() => removeProspect(prospect.key)}
                          >
                            {copy.prospective.remove(index + 1)}
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}

                {errorFor('prospective-incomplete') != null && (
                  <Alert tone="error" surface="tinted" role="alert">
                    {errorFor('prospective-incomplete')}
                  </Alert>
                )}

                <div className={styles.actions}>
                  <Button
                    variant="secondary"
                    size="md"
                    iconStart={<Icon name="add-01" size="sm" tone="inherit" decorative />}
                    onClick={addProspect}
                  >
                    {copy.prospective.add}
                  </Button>
                </div>
              </section>

              {/* «ملاحظات» */}
              <Textarea
                label={copy.fields.notes}
                placeholder={copy.notesPlaceholder}
                value={values.notes ?? ''}
                onChange={(event) => set('notes', event.target.value)}
              />
            </div>
          </div>
        )}

        {requestType !== '' && submitFailed && (
          <Alert tone="error" surface="tinted" role="alert">
            {content.errors.submitFailed}
          </Alert>
        )}
        <ApplicationErrorSummary title={copy.errors.summaryTitle} items={summaryItems} />
      </Panel>
    </WorkspacePage>
  );
}
