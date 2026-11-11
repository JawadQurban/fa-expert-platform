/**
 * UAT `BUG-080` (owner CR, reversing J-16/F5/AC-1) — the second way to name a
 * specific trainer on a request: the CV of a NEW, not yet accredited trainer.
 *
 * The owner's rulings shape the contract:
 * - the trainer-management team is told, and contacts the person ITSELF —
 *   nothing is sent to the referral's address, so no "invite" operation exists;
 * - once the person has signed in, staff link them **by user id** (`P-350`) and
 *   nominate them through the existing J-02 flow;
 * - the status then FOLLOWS their application (`applied`, `accredited`), and
 *   is served by the API, never derived here;
 * - the slot does not wait: it carries on through ordinary matching.
 */

/** What the centre sends, one per new trainer, with the request. */
export interface ProspectiveTrainerInput {
  readonly fullName: string;
  /** At least one of email and mobile — how the team reaches them. */
  readonly email?: string;
  readonly mobile?: string;
  /** The id `POST internal/attachments` (`prospective-trainer-cv`) returned. */
  readonly cvAttachmentId: string;
}

export const PROSPECTIVE_TRAINER_STATUSES = [
  'new',
  'contacted',
  'registered',
  'applied',
  'accredited',
  'dropped',
] as const;

export type ProspectiveTrainerStatus = (typeof PROSPECTIVE_TRAINER_STATUSES)[number];

/** The two statuses staff set by hand; the rest follow linking and the application. */
export type ProspectiveStatusAction = 'contacted' | 'dropped';

/** One referral, as the trainer-management team tracks it. */
export interface ProspectiveTrainerDto {
  readonly prospectiveId: string;
  readonly fullName: string;
  readonly email: string | null;
  readonly mobile: string | null;
  /** `url` is the API's attachment route. */
  readonly cv: { readonly fileName: string; readonly url: string };
  readonly status: ProspectiveTrainerStatus;
  readonly linkedUserId: string | null;
  readonly linkedUserName: string | null;
  readonly applicationId: string | null;
  readonly applicationReference: string | null;
  readonly applicationStatus: string | null;
  readonly createdAt: string;
}

/** A referral the page can hold while the form is filled (`''` = not yet given). */
export interface ProspectiveTrainerDraft {
  readonly fullName: string;
  readonly email: string;
  readonly mobile: string;
  readonly cvAttachmentId: string;
}

/** Name, a way to reach them, and their stored CV — the server's own rule. */
export function prospectiveComplete(draft: ProspectiveTrainerInput): boolean {
  const has = (value: string | undefined) => value != null && value.trim() !== '';
  return (
    has(draft.fullName) && (has(draft.email) || has(draft.mobile)) && has(draft.cvAttachmentId)
  );
}

/** Which actions a referral still allows, from its served status. */
export function prospectiveActions(status: ProspectiveTrainerStatus): {
  readonly contact: boolean;
  readonly link: boolean;
  readonly drop: boolean;
} {
  return {
    contact: status === 'new',
    link: status === 'new' || status === 'contacted',
    drop: status === 'new' || status === 'contacted' || status === 'registered',
  };
}
