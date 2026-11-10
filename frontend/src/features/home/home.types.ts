import type { TrainerClassification } from '../directory/directory.types';
import type { RatingState } from '../profile/profile.types';
import type { SlaDto } from '../../shared/types/sla';
import type { ApplicationService } from '../applications/application.types';
import type { TrainingMaterialStatus } from '../engagements/offer.types';

/**
 * EH-TP-01 (Portal Home) contracts — CAP-09 (personal), flow entry surface. A
 * read-only, **role-scoped** (`BR-0902` — own data only) personal overview the
 * trainer sees after login. Consumed **only** through `homeService` (mock now,
 * the future Expert Hub metrics/summary API later).
 *
 * The figures are **live-read, derived** personal metrics (`BR-0904` — no stored
 * source), not the deferred management KPI set (`G9`/`G13`). The rating is the
 * **calculated** indicator (`02D`, P-06) — never raw MTM, never editable — with
 * `pending` / `unavailable` states surfaced only on the rating tile (`§0.2`).
 */

/** Grouped application counts (presentation groupings over `P-05`, not metrics). */
export interface HomeApplicationsSummary {
  readonly total: number;
  readonly inProgress: number;
  readonly approved: number;
  /** Draft + agreement-pending — the states where the trainer must act. */
  readonly requiresAction: number;
}

export type HomeNotificationKind = 'info' | 'success' | 'action';

/** One item in the recent-notifications preview (P-09). */
export interface HomeNotificationDto {
  readonly id: string;
  readonly kind: HomeNotificationKind;
  readonly title: string;
  readonly at: string;
  readonly read: boolean;
}

export interface PortalHomeDto {
  readonly displayName: string;
  /**
   * ⚠️ **Null for anyone who is not a trainer.** A classification is a fact
   * about a trainer; the API used to answer `certified` for anyone with no
   * trainer file at all, so the portal greeted people who had never applied as
   * «مدرب معتمد». `null` is the honest answer, and the page says what they are
   * instead.
   */
  readonly classification: TrainerClassification | null;
  readonly applications: HomeApplicationsSummary;
  /** Same figure as `services.programs`; kept for the older single card. */
  readonly programsCount: number;
  /** Calculated overall; `null` unless `ratingState === 'calculated'`. */
  readonly overallRating: number | null;
  readonly ratingState: RatingState;
  readonly ratingLastRefreshedAt: string | null;
  /** Public-directory visibility (`BR-1002`) — shown as a status, links to Profile. */
  readonly visibilityConsent: boolean;
  readonly notifications: readonly HomeNotificationDto[];
  /** `false` ⇒ a brand-new trainer with no activity yet (empty state). */
  readonly hasActivity: boolean;
  /** BUG-028 — the caller's next interview (J-06), `null` when none is ahead. */
  readonly upcomingInterview: HomeInterviewDto | null;
  /**
   * «بانتظارك» (`TR-Home-v2`, P-395) — what the caller owes a move on, offers
   * first. Read server-side from the tables the linked pages read; the page
   * never assembles it. Absent from an older API, which the page reads as none.
   */
  readonly todos?: readonly HomeTodoDto[];
  /**
   * BUG-057 (J-27) — one count per service the trainer delivers for the
   * Academy, read server-side (`HomeServiceCountsWire`); the page never
   * computes one. A service with nothing delivered is a real `0`.
   */
  readonly services: HomeServiceCounts;
  /**
   * BUG-072 (J-01, P-264) — whether to ask «أكمل بيانات ملفك». True only for a
   * trainer (the role granted from the Academy's record) with no Expert Hub
   * trainer file who has never submitted an application; decided server-side.
   */
  readonly profileCompletionRequired: boolean;
}

/**
 * Delivered work per service. `programs` = the Academy's delivered-programme
 * record plus live trainer engagements not yet in it; the other three = live
 * engagements of that service (withdrawn and cancelled ones excluded).
 */
export interface HomeServiceCounts {
  readonly programs: number;
  readonly consultations: number;
  readonly contentDevelopment: number;
  readonly questionWriting: number;
}

/** The kinds of item on the home to-do list, in the order the API sends them. */
export type HomeTodoKind = 'offer' | 'agreement' | 'interview' | 'material' | 'draft';

/**
 * One to-do item. `targetId` keys the page it opens: the application for an
 * agreement, an interview or a draft; the submission for material; the offer
 * for an offer. `reference` is the application's, or the assignment request's
 * for an offer or material; `null` on a draft, which has none yet.
 */
export interface HomeTodoDto {
  readonly kind: HomeTodoKind;
  readonly targetId: string;
  readonly reference: string | null;
  readonly programName: string | null;
  readonly slotNumber: number | null;
  readonly services: readonly ApplicationService[];
  /** Material only: `awaiting_upload` or `changes_requested`. */
  readonly status: TrainingMaterialStatus | null;
  /** Offer only — the response window, the countdown the offers page shows. */
  readonly sla: SlaDto | null;
  /** Draft only — when it was last saved. */
  readonly updatedAt: string | null;
}

/**
 * Where the caller's next interview stands (BUG-028, second pass). The first
 * fix showed only a confirmed time, so an applicant whose times had just been
 * proposed — the most common state — saw no interview on their home at all.
 */
export type HomeInterviewState =
  'awaiting-selection' | 'reschedule-pending' | 'scheduled' | 'in-progress';

/**
 * The caller's next interview, read from J-06's own record. `startsAt` is set
 * only once a time is confirmed (`scheduled`, `in-progress`); a proposal not
 * yet picked and a pending reschedule have no time to show, but the interview
 * is still the next thing on their file.
 */
export interface HomeInterviewDto {
  readonly applicationId: string;
  readonly reference: string;
  readonly startsAt: string | null;
  readonly ticketNumber: string | null;
  readonly reschedulePending: boolean;
  readonly state: HomeInterviewState;
}
