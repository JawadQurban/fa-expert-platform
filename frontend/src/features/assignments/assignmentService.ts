import type { Result } from '@/types';
import { isModuleLive } from '../../app/config/expertHubConfig';
import { createExpertHubApiClient } from '../../shared/services/apiClient';
import type { ExpertHubApiClient, ExpertHubApiError } from '../../shared/services/apiClient';
import { createMockAssignmentProvider } from './mockAssignmentProvider';
import type {
  AssignmentRequestDetailDto,
  AssignmentRequestSummaryDto,
  AssignmentServiceType,
} from './assignment.types';
import type { CreateCentreRequestInput } from './centreRequestForm.types';
import type {
  CandidatePoolDto,
  ManualSearchResultDto,
  MatchingRunDto,
  MatchingViewerDto,
  PoolDecisionInput,
  RequestedNomineeDto,
  SendPoolInput,
} from './matching.types';
import type { ProspectiveStatusAction, ProspectiveTrainerDto } from './prospectiveTrainer.types';

/**
 * Expert Hub assignment-request service — EH-INT-09 (CAP-05).
 *
 * ⚠️ 2026-08-30 — request capture follows the owner-supplied centre form
 * (`DM-GAP-06`, `centreRequestForm.types.ts`), which replaced J-16's FAST
 * plan-selection capture. **The frontend still never calls FAST** (`02C` §5),
 * and nothing on this surface can create a programme or plan there (F2/AC-3).
 */

export const ASSIGNMENTS_API_VERSION = 'v1';

/** One dropdown row for the form's served lookups (centre / employee / nominee). */
export interface RequestLookupOptionDto {
  readonly value: string;
  readonly labelAr: string;
  readonly labelEn: string;
}

/** A stored upload, as `POST internal/attachments` answers it. */
export interface UploadedAttachmentDto {
  readonly attachmentId: string;
  readonly fileName: string;
  readonly sizeBytes: number;
  readonly downloadUrl: string;
  /**
   * ⚠️ `not-scanned` until the antivirus pass exists (`G27`). Carried, never
   * rendered as a verdict: no page may call an unchecked file safe.
   */
  readonly scanStatus: string | null;
}

/** RUN-030 / BUG-004 — one of the Academy's approved FAST programmes. */
export interface FastProgramOptionDto {
  readonly programId: string;
  readonly code: string | null;
  readonly nameAr: string;
  readonly nameEn: string;
  readonly isCustom: boolean;
}

/** `available: false` — FAST is off or unreachable; the form is filled by hand. */
export interface FastProgrammesDto {
  readonly available: boolean;
  /** The Training API is set up here: forms 1–2 must then link a plan (`P-362`). */
  readonly configured: boolean;
  readonly items: readonly FastProgramOptionDto[];
}

/** An open plan of a programme. */
export interface FastPlanOptionDto {
  readonly planId: string;
  readonly planCode: string | null;
  readonly startDate: string | null;
  readonly endDate: string | null;
  readonly city: { readonly ar: string; readonly en: string } | null;
  readonly deliveryMode: string | null;
  readonly hasTrainer: boolean;
}

/** The request fields a FAST plan fills; `null` is left for the centre to enter. */
export interface FastPulledFieldsDto {
  readonly programName: string | null;
  readonly daysCount: number | null;
  readonly daysCountOther: boolean | null;
  readonly dateFrom: string | null;
  readonly dateTo: string | null;
  readonly period: string | null;
  readonly deliveryMechanism: string | null;
  readonly city: string | null;
  readonly language: string | null;
  readonly traineeLevel: string | null;
  readonly clientName: string | null;
}

export interface FastPlanPrefillDto {
  readonly planId: string;
  readonly programId: string | null;
  readonly planCode: string | null;
  readonly status: string | null;
  /** False for a closed, final-closed, cancelled or ended plan. */
  readonly assignable: boolean;
  readonly fields: FastPulledFieldsDto;
  /** FAST holds the programme's prospectus: the brochure need not be uploaded. */
  readonly hasProspectus: boolean;
}

/** Form 4 — one programme, pulled (no plan, `P-363`). */
export interface FastProgrammePrefillDto {
  readonly programId: string;
  readonly code: string | null;
  readonly fields: FastPulledFieldsDto;
  readonly hasProspectus: boolean;
}

/** What a request is linked to in FAST — a plan (forms 1–2) or a programme (form 4). */
export interface FastLinkDto {
  readonly planId: string | null;
  readonly programId: string;
  /** The plan code or programme code, as shown to the centre. */
  readonly label: string;
  readonly hasProspectus: boolean;
  readonly fields: FastPulledFieldsDto;
}

export interface AssignmentService {
  /** RUN-030 / BUG-004 — FAST's approved programmes with an upcoming plan. */
  listFastProgrammes(
    query: string,
    upcomingPlansOnly?: boolean
  ): Promise<Result<FastProgrammesDto, ExpertHubApiError>>;
  /** Form 4 — one programme, pulled. */
  getFastProgramme(programId: string): Promise<Result<FastProgrammePrefillDto, ExpertHubApiError>>;
  /** The programme's open plans. */
  listFastPlans(
    programId: string
  ): Promise<Result<readonly FastPlanOptionDto[], ExpertHubApiError>>;
  /** One plan, pulled: may it be assigned, and what it fills. */
  getFastPlan(planId: string): Promise<Result<FastPlanPrefillDto, ExpertHubApiError>>;
  listRequests(): Promise<Result<readonly AssignmentRequestSummaryDto[], ExpertHubApiError>>;
  getRequest(requestId: string): Promise<Result<AssignmentRequestDetailDto, ExpertHubApiError>>;
  /** «اسم المركز» — the centres list (reference data, served like P-144's). */
  listCentres(): Promise<Result<readonly RequestLookupOptionDto[], ExpertHubApiError>>;
  /** «اسم المسؤول» — the entering-employee list the workbook names. */
  listResponsibleEmployees(): Promise<Result<readonly RequestLookupOptionDto[], ExpertHubApiError>>;
  /** «إضافة مدرب/استشاري محدد» — optional nominee choices (trainer directory). */
  /**
   * J-16/F5/AC-1 — the people currently approved for `service` (accredited for
   * it, with an active or idle file); every accredited trainer when omitted.
   */
  listNomineeOptions(
    service?: AssignmentServiceType
  ): Promise<Result<readonly RequestLookupOptionDto[], ExpertHubApiError>>;
  /**
   * «النشرة التعريفية» — store the brochure FIRST; the request then carries the
   * returned `attachmentId` (J-01's document rule, 422 on format/size).
   */
  uploadBrochure(file: File): Promise<Result<UploadedAttachmentDto, ExpertHubApiError>>;
  /** Submit the centre form; the server issues the reference and enters matching. */
  createRequest(
    input: CreateCentreRequestInput
  ): Promise<Result<AssignmentRequestSummaryDto, ExpertHubApiError>>;

  /* ── J-17 — matching and nomination ──────────────────────────────────── */

  /** The pool and the viewer's rights for one request. */
  getMatching(requestId: string): Promise<
    Result<
      {
        readonly pool: CandidatePoolDto;
        readonly viewer: MatchingViewerDto;
        /** UAT `BUG-081` — the centre's named people, for staff review. */
        readonly requestedNominees?: readonly RequestedNomineeDto[] | null;
      },
      ExpertHubApiError
    >
  >;
  /**
   * **J-17/F1** — run the engine. Ranking is entirely the server's: the
   * exclusionary criteria depend on the trainer's confirmed engagements and file
   * status, and the weights are unapproved configuration (`DM-GAP-05`). The page
   * ranks nothing; it renders a ranked list.
   *
   * **F1/AC-4** — one cycle, one pool, whatever the headcount.
   */
  runMatching(requestId: string): Promise<Result<MatchingRunDto, ExpertHubApiError>>;
  /**
   * **J-17/F2/AC-1** — the manual path. Searches the trainer base by name
   * (Arabic or English, hamza / ta-marbuta / diacritics folded — `BUG-039`),
   * and answers in the run's two lists, so F3's exclusions and pool rules apply
   * identically to whatever staff pick — and an excluded match is shown with
   * its reason rather than silently missing.
   */
  searchCandidates(
    requestId: string,
    query: string
  ): Promise<Result<ManualSearchResultDto, ExpertHubApiError>>;
  /**
   * **J-17/F3/AC-1** — send the pool **as one batch**. There is no
   * send-one-candidate operation, by design.
   *
   * F3/AC-3 — the schedule-conflict exclusion is re-checked here, "regardless of
   * which matching path was used", so a manually-picked conflicted trainer is
   * refused rather than presented.
   */
  sendPool(
    requestId: string,
    input: SendPoolInput
  ): Promise<Result<CandidatePoolDto, ExpertHubApiError>>;
  /** **J-17/F4** — the requesting party's per-candidate decision and ranking. */
  decidePool(
    requestId: string,
    input: PoolDecisionInput
  ): Promise<Result<CandidatePoolDto, ExpertHubApiError>>;

  /* ── UAT `BUG-080` — new trainers named by their CV ─────────────────── */

  /** Store a referral's CV first; the request carries the returned id. */
  uploadProspectiveCv(file: File): Promise<Result<UploadedAttachmentDto, ExpertHubApiError>>;
  /** The request's referrals, with their served status. */
  listProspectiveTrainers(
    requestId: string
  ): Promise<Result<readonly ProspectiveTrainerDto[], ExpertHubApiError>>;
  /** «تم التواصل» / «استبعاد» — answers with the updated list. */
  setProspectiveStatus(
    requestId: string,
    prospectiveId: string,
    status: ProspectiveStatusAction
  ): Promise<Result<readonly ProspectiveTrainerDto[], ExpertHubApiError>>;
  /** `P-350` — link the referral to an existing user, by user id. */
  linkProspectiveTrainer(
    requestId: string,
    prospectiveId: string,
    userId: string
  ): Promise<Result<readonly ProspectiveTrainerDto[], ExpertHubApiError>>;
}

/** Future-API provider — already wired to the versioned endpoint shape. */
export function createHttpAssignmentProvider(
  client: ExpertHubApiClient = createExpertHubApiClient()
): AssignmentService {
  const base = `${ASSIGNMENTS_API_VERSION}/internal/assignment-requests`;
  return {
    listFastProgrammes(query, upcomingPlansOnly = true) {
      const params = [
        ...(query.trim() === '' ? [] : [`q=${encodeURIComponent(query.trim())}`]),
        ...(upcomingPlansOnly ? [] : ['upcomingPlansOnly=false']),
      ];
      const suffix = params.length === 0 ? '' : `?${params.join('&')}`;
      return client.get<FastProgrammesDto>(`${base}/lookups/fast-programmes${suffix}`);
    },
    getFastProgramme(programId) {
      return client.get<FastProgrammePrefillDto>(
        `${base}/lookups/fast-programmes/${encodeURIComponent(programId)}`
      );
    },
    listFastPlans(programId) {
      return client.get<readonly FastPlanOptionDto[]>(
        `${base}/lookups/fast-programmes/${encodeURIComponent(programId)}/plans`
      );
    },
    getFastPlan(planId) {
      return client.get<FastPlanPrefillDto>(
        `${base}/lookups/fast-plans/${encodeURIComponent(planId)}`
      );
    },
    listRequests() {
      return client.get<readonly AssignmentRequestSummaryDto[]>(base);
    },
    getRequest(requestId) {
      return client.get<AssignmentRequestDetailDto>(`${base}/${encodeURIComponent(requestId)}`);
    },
    listCentres() {
      // The approved OPERATIONAL centres (Assignment Matrix). Not
      // `internal/centres`, which is access scope and serves another shape.
      return client.get<readonly RequestLookupOptionDto[]>(`${base}/lookups/centres`);
    },
    listResponsibleEmployees() {
      return client.get<readonly RequestLookupOptionDto[]>(`${base}/lookups/responsible-employees`);
    },
    listNomineeOptions(service) {
      const query = service == null ? '' : `?service=${encodeURIComponent(service)}`;
      return client.get<readonly RequestLookupOptionDto[]>(`${base}/lookups/nominees${query}`);
    },
    uploadBrochure(file) {
      // The application form's multipart shape: the file and what it is for.
      const payload = new FormData();
      payload.append('purpose', 'assignment-brochure');
      payload.append('file', file);
      return client.post<UploadedAttachmentDto>(
        `${ASSIGNMENTS_API_VERSION}/internal/attachments`,
        payload
      );
    },
    createRequest(input) {
      return client.post<AssignmentRequestSummaryDto>(base, input);
    },
    getMatching(requestId) {
      return client.get<{
        pool: CandidatePoolDto;
        viewer: MatchingViewerDto;
        requestedNominees?: readonly RequestedNomineeDto[] | null;
      }>(`${base}/${encodeURIComponent(requestId)}/matching`);
    },
    runMatching(requestId) {
      return client.post<MatchingRunDto>(`${base}/${encodeURIComponent(requestId)}/matching/run`);
    },
    searchCandidates(requestId, query) {
      const suffix = query.trim() === '' ? '' : `?q=${encodeURIComponent(query.trim())}`;
      return client.get<ManualSearchResultDto>(
        `${base}/${encodeURIComponent(requestId)}/matching/candidates${suffix}`
      );
    },
    sendPool(requestId, input) {
      return client.post<CandidatePoolDto>(`${base}/${encodeURIComponent(requestId)}/pool`, input);
    },
    decidePool(requestId, input) {
      return client.post<CandidatePoolDto>(
        `${base}/${encodeURIComponent(requestId)}/pool/decision`,
        input
      );
    },
    uploadProspectiveCv(file) {
      const payload = new FormData();
      payload.append('purpose', 'prospective-trainer-cv');
      payload.append('file', file);
      return client.post<UploadedAttachmentDto>(
        `${ASSIGNMENTS_API_VERSION}/internal/attachments`,
        payload
      );
    },
    listProspectiveTrainers(requestId) {
      return client.get<readonly ProspectiveTrainerDto[]>(
        `${base}/${encodeURIComponent(requestId)}/prospective-trainers`
      );
    },
    setProspectiveStatus(requestId, prospectiveId, status) {
      return client.post<readonly ProspectiveTrainerDto[]>(
        `${base}/${encodeURIComponent(requestId)}/prospective-trainers/${encodeURIComponent(prospectiveId)}/status`,
        { status }
      );
    },
    linkProspectiveTrainer(requestId, prospectiveId, userId) {
      return client.post<readonly ProspectiveTrainerDto[]>(
        `${base}/${encodeURIComponent(requestId)}/prospective-trainers/${encodeURIComponent(prospectiveId)}/link`,
        { userId }
      );
    },
  };
}

function createDefaultService(): AssignmentService {
  return isModuleLive('assignments')
    ? createHttpAssignmentProvider()
    : createMockAssignmentProvider();
}

let serviceInstance: AssignmentService | null = null;

export function getAssignmentService(): AssignmentService {
  serviceInstance ??= createDefaultService();
  return serviceInstance;
}

/** Test seam: inject a seeded/failing provider (`null` restores the default). */
export function setAssignmentServiceForTesting(service: AssignmentService | null): void {
  serviceInstance = service;
}
