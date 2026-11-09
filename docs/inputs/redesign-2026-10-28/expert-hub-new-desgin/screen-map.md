# Expert Hub redesign — screen map

Maps every screen in `expert-hub-design/screen-inventory.md` (365 screens, 8 modules)
to the route and component that render it today. Mapping only — no code was changed.

Routes are absolute under the default base path `/expert-hub`
(`frontend/src/app/router/paths.ts`). A dialog or a state gives the route of the page
it appears on. Component paths are relative to the repository root.

**Status**

| Status | Meaning |
| --- | --- |
| `exists` | The app already renders this screen or state. Its layout may differ — the work is a restyle. |
| `new state only` | The page exists, but this state, dialog or branch is not rendered anywhere. |
| `new screen` | No page in the app serves it. |
| `not found` | No match could be identified. |

A trailing `?` marks an uncertain match; the Note says why.

How it was mapped: each design's visible copy was extracted (design-tool markup
stripped) and searched for in `frontend/src`. The designs were produced from the
current app's DOM, and most Arabic strings match the feature `*.content.ts` files word
for word, so a copy match was confirmed against the component branch that renders it.

## 1. Public (32)

| Design file | Module | Route | Component file(s) | Status | Note |
| --- | --- | --- | --- | --- | --- |

| PUB-Landing-v2 | 01 Public | `/expert-hub` | frontend/src/features/landing/LandingPage.tsx; frontend/src/features/landing/landing.content.ts | exists | About switcher «عن المنصة» + eligibility tab «من يمكنه التقديم؟» |
| PUB-Landing-Why-v2 | 01 Public | `/expert-hub` | frontend/src/features/landing/LandingPage.tsx (AboutPanels, `whyTab`) | exists | ContentSwitcher value `why` |
| PUB-Landing-Goals-v2 | 01 Public | `/expert-hub` | frontend/src/features/landing/LandingPage.tsx (AboutPanels, `goalsTab`) | exists | ContentSwitcher value `goals` |
| PUB-Landing-Fields-v2 | 01 Public | `/expert-hub` | frontend/src/features/landing/LandingPage.tsx (eligibility `Tabs`); landing.content.ts | exists | Eligibility tab id `fields` |
| PUB-Landing-Terms-v2 | 01 Public | `/expert-hub` | frontend/src/features/landing/LandingPage.tsx (eligibility `Tabs`); landing.content.ts | exists | Eligibility tab id `conditions` |
| TR-Directory-v2 | 01 Public | `/expert-hub/directory` | frontend/src/features/directory/TrainerDirectoryPage.tsx; components/TrainerCard.tsx | exists | Pattern hero, stats, card grid, pagination |
| TR-Directory-Filters-v2 | 01 Public | `/expert-hub/directory` | frontend/src/features/directory/components/DirectoryFilterBar.tsx | exists ? | Specialty `Select` exists (RUN-031); page header comment says filter refused — verify |
| PUB-Directory-Empty-v2 | 01 Public | `/expert-hub/directory` | frontend/src/features/directory/TrainerDirectoryPage.tsx (`EmptyState` branch) | exists | Clear-filters action when filters active |
| PUB-Directory-Error-v2 | 01 Public | `/expert-hub/directory` | frontend/src/features/directory/TrainerDirectoryPage.tsx (`ErrorState` branch) | exists | Retryable load error |
| TR-Directory-Profile-v2 | 01 Public | `/expert-hub/directory/:trainerId` | frontend/src/features/directory/PublicTrainerProfilePage.tsx | exists | Phase `ready` |
| PUB-Profile-NoPrograms-v2 | 01 Public | `/expert-hub/directory/:trainerId` | frontend/src/features/directory/PublicTrainerProfilePage.tsx (`content.programs.empty`) | exists | Empty programs list branch |
| PUB-Profile-Hidden-v2 | 01 Public | `/expert-hub/directory/:trainerId` | frontend/src/features/directory/PublicTrainerProfilePage.tsx (phase `not-found`); shared/components/PageLoadError.tsx | exists | 404 → `content.notFound` |
| PUB-Profile-Error-v2 | 01 Public | `/expert-hub/directory/:trainerId` | frontend/src/features/directory/PublicTrainerProfilePage.tsx (phase `error`); shared/components/PageLoadError.tsx | exists | Retryable |
| PUB-Login-v2 | 01 Public | `/expert-hub/login` | frontend/src/features/auth/LoginPage.tsx | exists | |
| PUB-Login-Expired-v2 | 01 Public | `/expert-hub/login` | frontend/src/features/auth/LoginPage.tsx (warning `Alert`) | exists | One-shot session-expired flag |
| PUB-Login-Redirecting-v2 | 01 Public | `/expert-hub/login` | frontend/src/features/auth/LoginPage.tsx (`c.redirectingNotice`) | exists | Auto-start SSO status alert |
| PUB-Callback-v2 | 01 Public | `/expert-hub/auth/callback` | frontend/src/features/auth/AuthCallbackPage.tsx | exists | Pending branch |
| PUB-Callback-Failed-v2 | 01 Public | `/expert-hub/auth/callback` | frontend/src/features/auth/AuthCallbackPage.tsx (`failed` branch) | exists | `c.failedTitle` |
| PUB-Unauthorized-v2 | 01 Public | `/expert-hub/unauthorized` | frontend/src/features/auth/UnauthorizedPage.tsx | exists | |
| PUB-NotFound-v2 | 01 Public | `/expert-hub/*` | frontend/src/features/system/ExpertHubNotFoundPage.tsx | exists | Catch-all |
| PUB-Activate-v2 | 01 Public | `/expert-hub/activate/:token` | frontend/src/features/identity/ActivationPage.tsx (`verification === 'yaqeen'`) | exists | Yaqeen form |
| PUB-Activate-Verifying-v2 | 01 Public | `/expert-hub/activate/:token` | frontend/src/features/identity/ActivationPage.tsx (`busy` → `content.yaqeen.verifying`) | exists | Busy button label |
| PUB-Activate-Failed-v2 | 01 Public | `/expert-hub/activate/:token` | frontend/src/features/identity/ActivationPage.tsx (`yaqeenFailed`) | exists | 422 → error Alert |
| PUB-Activate-Email-v2 | 01 Public | `/expert-hub/activate/:token` | frontend/src/features/identity/ActivationPage.tsx (`verification === 'email'`) | exists | Foreigner/GCC path |
| PUB-Activate-Existing-v2 | 01 Public | `/expert-hub/activate/:token` | frontend/src/features/identity/ActivationPage.tsx (`verification === 'existing-account'`) | exists | |
| PUB-Activate-Success-v2 | 01 Public | `/expert-hub/activate/:token` | frontend/src/features/identity/ActivationPage.tsx (phase `activated`) | exists | |
| PUB-Activate-Invalid-v2 | 01 Public | `/expert-hub/activate/:token` | frontend/src/features/identity/ActivationPage.tsx (phase `problem`, `invalid`) | exists | |
| PUB-Activate-Expired-v2 | 01 Public | `/expert-hub/activate/:token` | frontend/src/features/identity/ActivationPage.tsx (phase `problem`, 410) | exists | |
| PUB-Activate-Used-v2 | 01 Public | `/expert-hub/activate/:token` | frontend/src/features/identity/ActivationPage.tsx (phase `problem`, 409 `already-used`) | exists | |
| PUB-Activate-Unavailable-v2 | 01 Public | `/expert-hub/activate/:token` | frontend/src/features/identity/ActivationPage.tsx (phase `unavailable`) | exists | |
| PUB-Activate-Error-v2 | 01 Public | `/expert-hub/activate/:token` | frontend/src/features/identity/ActivationPage.tsx (phase `error`); activation.content.ts `loadTitle` | exists | Retryable |
| PUB-Landing-SignedIn-v2 | 01 Public | `/expert-hub` | frontend/src/features/landing/LandingPage.tsx; frontend/src/shared/components/ExpertHubMainHeader.tsx | exists ? | Landing itself is session-agnostic; only header reflects sign-in |

## 2. Join request (37)

| Design file | Module | Route | Component file(s) | Status | Note |
| --- | --- | --- | --- | --- | --- |

| J-Identity-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/NewApplicationPage.tsx (guest gate); frontend/src/features/identity/IdentityGate.tsx | exists | Guest with no identity session → IdentityGate Yaqeen path |
| J-Identity-Manual-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/identity/IdentityGate.tsx (`submitManual`) | exists | Foreigner/GCC manual identity |
| J-Identity-Failed-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/identity/IdentityGate.tsx (`yaqeenFailed`) | exists | 422 alert |
| J-Identity-NoMatch-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/identity/IdentityGate.tsx (outcome default → `noMatchTitle`) | exists | |
| J-Identity-Matched-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/identity/IdentityGate.tsx (outcome `matched-eligible`) | exists | |
| J-Identity-Blocked-Trainer-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/identity/IdentityGate.tsx (outcome `blocked-trainer`) | exists | |
| J-Identity-Blocked-Open-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/identity/IdentityGate.tsx (blocked-open outcome) | exists | |
| J-Identity-Unavailable-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/identity/IdentityGate.tsx (`unavailable`) | exists | RB-01 no provider configured |
| J-Services-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/NewApplicationPage.tsx; components/ServiceSelection.tsx | exists | Step 1 |
| J-Services-Guest-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/NewApplicationPage.tsx (`!canSaveDraft` guest banner, `draftBlocked`) | exists | identity.content `guest.*` |
| J-Services-Error-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/NewApplicationPage.tsx; components/ApplicationErrorSummary.tsx; ServiceSelection.tsx | exists | Step validation summary |
| J-Draft-Resumed-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/NewApplicationPage.tsx (`resumed` notice) | exists | `content.draft.resumedNotice` |
| J-Draft-Failed-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/NewApplicationPage.tsx (`saveFailed`) | exists | `draft.saveFailed` |
| J-Personal-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/NewApplicationPage.tsx; components/ApplicationFormSection.tsx; DynamicFieldRenderer.tsx | exists | Schema section step |
| J-Personal-Prefill-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/NewApplicationPage.tsx (`prefilledFields` → `content.prefill` Alert) | exists | |
| J-Personal-Verified-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/NewApplicationPage.tsx (`verified` → `readOnly`, P-392); DynamicFieldRenderer.tsx | exists ? | Locked verified identity fields; guest variant not separately confirmed |
| J-Personal-Errors-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/components/ApplicationErrorSummary.tsx; applicationValidation.ts | exists | Field errors + summary |
| J-Unsaved-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/NewApplicationPage.tsx (`Modal` on `blocker.state === 'blocked'`) | exists | useBlocker dialog |
| J-Education-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/NewApplicationPage.tsx; components/RepeatableSection.tsx | exists | Repeatable entries; empty certs = `empty` copy |
| J-Certs-Filled-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/components/RepeatableSection.tsx; AttachmentSection.tsx | exists | Certificate entry with per-entry attachment (P-394) |
| J-Experience-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/NewApplicationPage.tsx; components/RepeatableSection.tsx | exists | Schema section step |
| J-Training-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/NewApplicationPage.tsx; components/AttachmentSection.tsx | exists | Schema section step |
| J-Upload-Errors-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/components/AttachmentSection.tsx; newApplication.content.ts | exists | Format/size/count/upload/413/remove-failed messages all present |
| J-Availability-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/NewApplicationPage.tsx; components/ApplicationFormSection.tsx | exists | Schema section step |
| J-Review-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/components/ApplicationReview.tsx | exists | Review step |
| J-Review-Missing-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/components/ApplicationReview.tsx (`missingTitle`) | exists | Completeness list |
| J-Review-Guest-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/NewApplicationPage.tsx; components/ApplicationReview.tsx | new state only | Guest banner exists; review-step «سجّل الدخول لتقديم طلبك» panel/button absent |
| J-Confirm-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/NewApplicationPage.tsx (`Modal` `confirmOpen`) | exists | |
| J-Submit-Failed-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/NewApplicationPage.tsx (`submitFailed` Alert) | exists | |
| J-Submitted-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/NewApplicationPage.tsx (phase `submitted`) | exists | |
| J-Blocked-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/NewApplicationPage.tsx (phase `blocked`, `content.blocked`) | exists | Open application |
| J-Blocked-Trainer-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/NewApplicationPage.tsx (phase `blocked`, `content.blockedTrainer`) | exists | Links to add-service |
| J-Schema-Unavailable-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/NewApplicationPage.tsx (phase `schema-unavailable`) | exists | Schema 404 |
| J-Load-Error-v2 | 02 Join request | `/expert-hub/applications/new` | frontend/src/features/applications/NewApplicationPage.tsx (phase `error`, `loadErrorCopy`) | exists | |
| J-Nom-Form-v2 | 02 Join request | `/expert-hub/internal/nominations/:userId` | frontend/src/features/applications/NominationFormPage.tsx; NewApplicationPage.tsx (`nominee` prop) | exists | Same form on behalf of nominee |
| J-Nom-Success-v2 | 02 Join request | `/expert-hub/internal/nominations/:userId` | frontend/src/features/applications/NewApplicationPage.tsx (phase `submitted` + nominee); newApplication.content.ts `nomination.successTitle` | exists | |
| J-Nom-Blocked-v2 | 02 Join request | `/expert-hub/internal/nominations/:userId` | frontend/src/features/applications/NewApplicationPage.tsx (phase `blocked` && `nominee`) | exists | `nomination.blockedTitle` |

## 3. Trainer portal (87)

| Design file | Module | Route | Component file(s) | Status | Note |
| --- | --- | --- | --- | --- | --- |

| TR-Home-v2 | 03 Trainer portal | `/expert-hub/home` | frontend/src/features/home/PortalHomePage.tsx; frontend/src/features/home/components/CompleteProfilePrompt.tsx | exists | Ready phase + J-14 prompt; «بانتظارك» to-do list is new (no copy in repo) |
| TR-Home-v2-Empty | 03 Trainer portal | `/expert-hub/home` | frontend/src/features/home/PortalHomePage.tsx | exists | `EmptyState` branch, content.empty «لا يوجد نشاط بعد» |
| TR-Home-v2-Error | 03 Trainer portal | `/expert-hub/home` | frontend/src/features/home/PortalHomePage.tsx | exists | phase 'error' → errors.loadTitle with retry |
| TR-Applications-v2 | 03 Trainer portal | `/expert-hub/applications` | frontend/src/features/applications/MyApplicationsPage.tsx; components/ApplicationsList.tsx; components/MyServiceRequests.tsx | exists | List + metrics + BR-0101 blocked alert + service-requests section |
| TR-Applications-v2-NoResults | 03 Trainer portal | `/expert-hub/applications` | frontend/src/features/applications/MyApplicationsPage.tsx; components/ApplicationsFilterBar.tsx | exists | EmptyState noResultsTitle with clear-filters action |
| TR-Applications-v2-Empty | 03 Trainer portal | `/expert-hub/applications` | frontend/src/features/applications/MyApplicationsPage.tsx | exists | EmptyState when no applications at all |
| TR-Applications-v2-Error | 03 Trainer portal | `/expert-hub/applications` | frontend/src/features/applications/MyApplicationsPage.tsx | exists | ErrorState on load failure |
| TR-App-Draft-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId` | frontend/src/features/applications/ApplicationDetailPage.tsx; components/ApplicationsList.tsx | new state only ? | Draft rows link to /applications/new; detail has no «أكمل الطلب» action branch |
| TR-App-Submitted-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId` | frontend/src/features/applications/ApplicationDetailPage.tsx; components/StatusTimeline.tsx; components/ApplicationActionPanel.tsx | exists | status submitted, action 'none' → read-only panel |
| TR-App-Review-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId` | frontend/src/features/applications/ApplicationDetailPage.tsx; components/StatusTimeline.tsx | exists | status under-review, action 'none' |
| TR-App-Updating-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId` | frontend/src/features/applications/ApplicationDetailPage.tsx | exists | status 'updating' label exists; action 'none' |
| TR-App-Interview-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId` | frontend/src/features/applications/ApplicationDetailPage.tsx; components/InterviewPanel.tsx | exists | action 'manage-interview', proposed slots + SLA tag |
| TR-App-Interview-Confirm-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId` | frontend/src/features/applications/ApplicationDetailPage.tsx | exists | confirmSlot Modal (pending kind 'slot') |
| TR-App-Interview-Confirmed-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId` | frontend/src/features/applications/components/InterviewPanel.tsx | exists | Confirmed branch «موعدك المؤكَّد», meetingPending |
| TR-App-Reschedule-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId` | frontend/src/features/applications/components/InterviewPanel.tsx | exists | Reschedule dialog with optional note |
| TR-App-Reschedule-Pending-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId` | frontend/src/features/applications/components/InterviewPanel.tsx | exists | reschedule.pendingTitle branch with your note |
| TR-App-Interview-Done-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId` | frontend/src/features/applications/ApplicationDetailPage.tsx | exists | status interview-completed, action 'none' |
| TR-App-Accreditation-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId` | frontend/src/features/applications/ApplicationDetailPage.tsx; components/StatusTimeline.tsx | exists | approval-in-progress; timeline 'exempted' marker |
| TR-App-Approved-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId` | frontend/src/features/applications/ApplicationDetailPage.tsx | exists | status approved, action 'none' |
| TR-App-BankData-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId` | frontend/src/features/applications/ApplicationDetailPage.tsx; frontend/src/features/profile/components/BankDataSection.tsx | exists | action 'provide-bank-data' → BankDataSection |
| TR-App-Agreement-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId` | frontend/src/features/applications/ApplicationDetailPage.tsx; components/AgreementDecisionPanel.tsx; components/AgreementPreviewCard.tsx | exists | action 'decide-agreement' + agreement preview |
| TR-App-Agreement-Sign-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId` | frontend/src/features/applications/components/AgreementDecisionPanel.tsx | exists | signDialog with full-name e-signature |
| TR-App-Agreement-Modify-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId` | frontend/src/features/applications/components/AgreementDecisionPanel.tsx | exists | modificationDialog |
| TR-App-Agreement-Modify-Sent-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId` | frontend/src/features/applications/ApplicationDetailPage.tsx | exists | agreementState 'modification-requested' notice + note |
| TR-App-Agreement-Reject-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId` | frontend/src/features/applications/components/AgreementDecisionPanel.tsx | exists | rejectDialog with acknowledgement checkbox |
| TR-App-Active-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId` | frontend/src/features/applications/ApplicationDetailPage.tsx; components/SyncBanner.tsx | exists | SyncBanner synchronized; design puts sync in action card |
| TR-App-Rejected-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId` | frontend/src/features/applications/ApplicationDetailPage.tsx | exists | rejection.heading «سبب عدم القبول» section |
| TR-App-Closed-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId` | frontend/src/features/applications/ApplicationDetailPage.tsx | exists | agreementState 'declined' → declinedNotice |
| TR-App-NotFound-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId` | frontend/src/features/applications/ApplicationDetailPage.tsx | exists | 404 → errors.notFoundTitle with back link |
| TR-AddSvc-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId/add-service` | frontend/src/features/applications/AddServicePage.tsx; components/ServiceSelection.tsx | exists | Current services, selection, delta fields |
| TR-AddSvc-Confirm-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId/add-service` | frontend/src/features/applications/AddServicePage.tsx | exists | confirm Modal «تأكيد إضافة الخدمة» |
| TR-AddSvc-Success-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId/add-service` | frontend/src/features/applications/AddServicePage.tsx | exists | success panel with request id |
| TR-AddSvc-Pending-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId/add-service` | frontend/src/features/applications/AddServicePage.tsx | exists | errors.pending inline on selected service |
| TR-AddSvc-None-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId/add-service` | frontend/src/features/applications/AddServicePage.tsx | exists | selection.noneAvailable branch |
| TR-AddSvc-NoAgreement-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId/add-service` | frontend/src/features/applications/AddServicePage.tsx | exists | noAgreement auto-rejected result |
| TR-AddSvc-NotEligible-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId/add-service` | frontend/src/features/applications/AddServicePage.tsx | exists | errors.notEligibleTitle «غير متاح» |
| TR-AddSvc-Unavailable-v2 | 03 Trainer portal | `/expert-hub/applications/:applicationId/add-service` | frontend/src/features/applications/AddServicePage.tsx | exists | errors.fastUnavailableTitle with retry |
| TR-Eng-Offers-v2 | 03 Trainer portal | `/expert-hub/engagements` | frontend/src/features/engagements/MyEngagementsPage.tsx; components/OfferCard.tsx; components/PlanDetailsList.tsx | exists | Offers section; design uses tabs, app stacks sections |
| TR-Eng-Accept-v2 | 03 Trainer portal | `/expert-hub/engagements` | frontend/src/features/engagements/MyEngagementsPage.tsx; components/OfferCard.tsx | exists | Accept confirmation Modal |
| TR-Eng-Reject-v2 | 03 Trainer portal | `/expert-hub/engagements` | frontend/src/features/engagements/MyEngagementsPage.tsx; components/OfferCard.tsx | exists | Reject confirmation Modal |
| TR-Eng-Accepted-v2 | 03 Trainer portal | `/expert-hub/engagements` | frontend/src/features/engagements/MyEngagementsPage.tsx | exists | acceptedTitle success alert |
| TR-Eng-Rejected-v2 | 03 Trainer portal | `/expert-hub/engagements` | frontend/src/features/engagements/MyEngagementsPage.tsx | exists | rejectedTitle alert |
| TR-Eng-Gone-v2 | 03 Trainer portal | `/expert-hub/engagements` | frontend/src/features/engagements/MyEngagementsPage.tsx | exists | 409 → goneTitle alert |
| TR-Eng-Confirmed-v2 | 03 Trainer portal | `/expert-hub/engagements` | frontend/src/features/engagements/MyEngagementsPage.tsx; components/EngagementCard.tsx | exists | Confirmed section; design is a tab |
| TR-Eng-Past-v2 | 03 Trainer portal | `/expert-hub/engagements` | frontend/src/features/engagements/MyEngagementsPage.tsx; components/EngagementCard.tsx | exists | Past section (cards); design shows a table in a tab |
| TR-Eng-Offers-Empty-v2 | 03 Trainer portal | `/expert-hub/engagements` | frontend/src/features/engagements/MyEngagementsPage.tsx | exists | offers emptyTitle EmptyState |
| TR-Eng-Confirmed-Empty-v2 | 03 Trainer portal | `/expert-hub/engagements` | frontend/src/features/engagements/MyEngagementsPage.tsx | exists | engagements emptyTitle EmptyState |
| TR-Eng-Past-Empty-v2 | 03 Trainer portal | `/expert-hub/engagements` | frontend/src/features/engagements/MyEngagementsPage.tsx | exists | pastEmptyTitle EmptyState |
| TR-Eng-Error-v2 | 03 Trainer portal | `/expert-hub/engagements` | frontend/src/features/engagements/MyEngagementsPage.tsx | exists | loadTitle «تعذّر تحميل البيانات» ErrorState |
| TR-Eng-Detail-v2 | 03 Trainer portal | `/expert-hub/engagements/:engagementId` | frontend/src/features/execution/EngagementDetailPage.tsx | exists | Not-started, in-person venue; design adds tabs |
| TR-Eng-Detail-Online-v2 | 03 Trainer portal | `/expert-hub/engagements/:engagementId` | frontend/src/features/execution/EngagementDetailPage.tsx | exists | In-progress, scheduleChanged alert, meeting link pending |
| TR-Eng-Detail-Enrolment-v2 | 03 Trainer portal | `/expert-hub/engagements/:engagementId` | frontend/src/features/execution/EngagementDetailPage.tsx | exists | Enrolment section; design shows as tab |
| TR-Eng-Detail-Attendance-v2 | 03 Trainer portal | `/expert-hub/engagements/:engagementId` | frontend/src/features/execution/EngagementDetailPage.tsx | exists | Attendance section; design shows as tab |
| TR-Eng-Detail-Evaluations-v2 | 03 Trainer portal | `/expert-hub/engagements/:engagementId` | frontend/src/features/execution/EngagementDetailPage.tsx | exists | MTM evaluations section; design shows as tab |
| TR-Eng-Detail-Unavailable-v2 | 03 Trainer portal | `/expert-hub/engagements/:engagementId` | frontend/src/features/execution/EngagementDetailPage.tsx | exists ? | Per-layer «غير متاحة حاليًا» copy exists; exact panel unclear in design |
| TR-Eng-Withdraw-v2 | 03 Trainer portal | `/expert-hub/engagements/:engagementId` | frontend/src/features/withdrawal/components/TerminationPanel.tsx; frontend/src/features/execution/EngagementDetailPage.tsx | exists | Withdrawal dialog with reason + note |
| TR-Eng-Withdrawn-v2 | 03 Trainer portal | `/expert-hub/engagements/:engagementId` | frontend/src/features/withdrawal/components/TerminationPanel.tsx; frontend/src/features/withdrawal/components/TerminationSummary.tsx | exists | doneTitle «سُجّل اعتذارك», terminated lifecycle |
| TR-Eng-Withdraw-Deadline-v2 | 03 Trainer portal | `/expert-hub/engagements/:engagementId` | frontend/src/features/withdrawal/components/TerminationPanel.tsx | exists | Deadline-passed alert (4-day rule) |
| TR-Eng-Detail-Completed-v2 | 03 Trainer portal | `/expert-hub/engagements/:engagementId` | frontend/src/features/execution/EngagementDetailPage.tsx | exists | lifecycle completed note |
| TR-Eng-Detail-Cancelled-v2 | 03 Trainer portal | `/expert-hub/engagements/:engagementId` | frontend/src/features/execution/EngagementDetailPage.tsx; frontend/src/features/withdrawal/components/TerminationSummary.tsx | exists | lifecycle cancelled + reason |
| TR-Eng-Detail-NotFound-v2 | 03 Trainer portal | `/expert-hub/engagements/:engagementId` | frontend/src/features/execution/EngagementDetailPage.tsx | exists | 404 → notFoundTitle «الارتباط غير موجود» |
| TR-Subs-v2 | 03 Trainer portal | `/expert-hub/submissions` | frontend/src/features/submissions/MySubmissionsPage.tsx; components/SubmissionRounds.tsx | exists | Awaiting-upload + uploaded rows |
| TR-Subs-Changes-v2 | 03 Trainer portal | `/expert-hub/submissions` | frontend/src/features/submissions/MySubmissionsPage.tsx; components/SubmissionRounds.tsx | exists | changesRequested status + review log |
| TR-Subs-Approved-v2 | 03 Trainer portal | `/expert-hub/submissions` | frontend/src/features/submissions/MySubmissionsPage.tsx | exists | approvedTitle «اعتُمد الملف» |
| TR-Subs-Errors-v2 | 03 Trainer portal | `/expert-hub/submissions` | frontend/src/features/submissions/MySubmissionsPage.tsx | exists | fileFormat / size validation errors |
| TR-Subs-Empty-v2 | 03 Trainer portal | `/expert-hub/submissions` | frontend/src/features/submissions/MySubmissionsPage.tsx | exists | emptyTitle «لا توجد مواد مطلوبة منك» |
| TR-Ent-v2 | 03 Trainer portal | `/expert-hub/entitlements` | frontend/src/features/entitlements/MyEntitlementsPage.tsx | exists | ERP table + no-dispute note |
| TR-Ent-Empty-v2 | 03 Trainer portal | `/expert-hub/entitlements` | frontend/src/features/entitlements/MyEntitlementsPage.tsx | exists | EmptyState when no rows |
| TR-Notif-v2 | 03 Trainer portal | `/expert-hub/notifications` | frontend/src/features/notifications/MyNotificationsPage.tsx; frontend/src/features/notifications/LinkifiedText.tsx | exists | Inbox list, newest first |
| TR-Notif-Empty-v2 | 03 Trainer portal | `/expert-hub/notifications` | frontend/src/features/notifications/MyNotificationsPage.tsx | exists | EmptyState branch |
| TR-Profile-v2 | 03 Trainer portal | `/expert-hub/profile` (tab overview) | frontend/src/features/profile/MyProfilePage.tsx; components/ProfileHeader.tsx; components/ProfileFieldsForm.tsx | exists | Tabs, defaultActiveId 'overview' |
| TR-Profile-BankData-v2 | 03 Trainer portal | `/expert-hub/profile` (tab overview) | frontend/src/features/profile/MyProfilePage.tsx; components/BankDataSection.tsx | exists | Bank-data section leads overview tab when requested |
| TR-Profile-Request-Change-v2 | 03 Trainer portal | `/expert-hub/profile` (tab overview) | frontend/src/features/profile/MyProfilePage.tsx; components/ProfileFieldsForm.tsx | exists | Change-request Modal for locked FAST field |
| TR-Profile-Bio-Draft-v2 | 03 Trainer portal | `/expert-hub/profile` (tab overview) | frontend/src/features/profile/components/BioSection.tsx | exists | bio status 'ai_draft' |
| TR-Profile-Bio-Pending-v2 | 03 Trainer portal | `/expert-hub/profile` (tab overview) | frontend/src/features/profile/components/BioSection.tsx | exists | bio status 'pending_review' |
| TR-Profile-Bio-Returned-v2 | 03 Trainer portal | `/expert-hub/profile` (tab overview) | frontend/src/features/profile/components/BioSection.tsx | exists | bio status 'returned' with reviewer note |
| TR-Profile-Not-Accredited-v2 | 03 Trainer portal | `/expert-hub/profile` (tab overview) | frontend/src/features/profile/MyProfilePage.tsx | exists | notAccreditedTitle alert for FAST-sourced trainer |
| TR-Profile-Services-v2 | 03 Trainer portal | `/expert-hub/profile` (tab services) | frontend/src/features/profile/MyProfilePage.tsx | exists | «النطاق المعتمد» services + specialisations |
| TR-Profile-Programs-v2 | 03 Trainer portal | `/expert-hub/profile` (tab programs) | frontend/src/features/profile/MyProfilePage.tsx; components/AcademyRecordList.tsx; components/AcademyContracts.tsx | exists | Program history, academy records, contracts |
| TR-Profile-Ratings-v2 | 03 Trainer portal | `/expert-hub/profile` (tab ratings) | frontend/src/features/profile/components/RatingsSection.tsx | exists | Overall + per-programme ratings |
| TR-Profile-Visibility-v2 | 03 Trainer portal | `/expert-hub/profile` (tab visibility) | frontend/src/features/profile/components/VisibilityConsent.tsx | exists | Consent switch |
| TR-Profile-Consent-v2 | 03 Trainer portal | `/expert-hub/profile` (tab visibility) | frontend/src/features/profile/MyProfilePage.tsx; components/VisibilityConsent.tsx | exists | consentModal «تأكيد تغيير الظهور» |
| TR-Profile-Visibility-NA-v2 | 03 Trainer portal | `/expert-hub/profile` (tab visibility) | frontend/src/features/profile/components/VisibilityConsent.tsx | exists | Switch disabled when `!established`, explains why |
| TR-Profile-Error-v2 | 03 Trainer portal | `/expert-hub/profile` | frontend/src/features/profile/MyProfilePage.tsx; frontend/src/shared/components/PageLoadError.tsx | exists | PageLoadError «تعذّر تحميل الملف» |
| TR-Header-Account-v2 | 03 Trainer portal | `/expert-hub/home` (any trainer route) | frontend/src/shared/components/ExpertHubMainHeader.tsx; frontend/src/shared/content/header.content.ts | exists | AccountMenu open: name + portal links + logout |
| TR-Notif-Loading-v2 | 03 Trainer portal | `/expert-hub/notifications` | frontend/src/features/notifications/MyNotificationsPage.tsx | exists | Loading skeleton branch |
| TR-Notif-Error-v2 | 03 Trainer portal | `/expert-hub/notifications` | frontend/src/features/notifications/MyNotificationsPage.tsx | exists | ErrorState with retry |

## 4. Staff: request flow (56)

| Design file | Module | Route | Component file(s) | Status | Note |
| --- | --- | --- | --- | --- | --- |

| SR-Home-v2 | 04 Staff request flow | `/expert-hub/internal` | frontend/src/features/internal/InternalDashboardPage.tsx; features/internal/components/DashboardWorkQueue.tsx | exists | Dashboard: work queue, SLA, stage distribution, interviews, latest, quick links |
| SR-Home-Error-v2 | 04 Staff request flow | `/expert-hub/internal` | frontend/src/features/internal/InternalDashboardPage.tsx; frontend/src/shared/components/PageLoadError.tsx | exists | `loadError != null` → PageLoadError ("تعذّر تحميل لوحة العمل") |
| SR-Requests-v2 | 04 Staff request flow | `/expert-hub/internal/applications` | frontend/src/features/internal/ApplicationInboxPage.tsx; features/internal/components/InboxList.tsx | exists | Inbox, status tabs "الكل", search, table, pagination |
| SR-Requests-Interview-v2 | 04 Staff request flow | `/expert-hub/internal/applications` | frontend/src/features/internal/ApplicationInboxPage.tsx; features/internal/components/InboxList.tsx | exists | Status filter set to interview-scheduled |
| SR-Requests-NoResults-v2 | 04 Staff request flow | `/expert-hub/internal/applications` | frontend/src/features/internal/ApplicationInboxPage.tsx | exists | EmptyState `inbox.noResults` with clear-filter action |
| SR-Requests-Empty-v2 | 04 Staff request flow | `/expert-hub/internal/applications` | frontend/src/features/internal/ApplicationInboxPage.tsx | exists | EmptyState `inbox.empty` ("لا توجد طلبات") |
| SR-Requests-Error-v2 | 04 Staff request flow | `/expert-hub/internal/applications` | frontend/src/features/internal/ApplicationInboxPage.tsx | exists | ErrorState "تعذّر تحميل الطلبات" with retry |
| SR-Nominations-v2 | 04 Staff request flow | `/expert-hub/internal/nominations` | frontend/src/features/applications/NominationsPage.tsx; features/applications/newApplication.content.ts | exists | Search results table; row states fill / open-application / accredited |
| SR-Nominations-None-v2 | 04 Staff request flow | `/expert-hub/internal/nominations` | frontend/src/features/applications/NominationsPage.tsx | exists | EmptyState `search.noResultsTitle` ("لا يوجد مستخدم مطابق") |
| SR-App-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id` | frontend/src/features/screening/ScreeningDetailPage.tsx; features/screening/components/ServiceScorePanel.tsx; features/screening/components/ScreeningDecisionPanel.tsx | exists | Score tab + qualitative insight + decision panel; stage stepper is design addition |
| SR-App-Errors-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id` | frontend/src/features/screening/components/ScreeningDecisionPanel.tsx | exists | `errorsHeading` summary, e.g. exemption-reason-missing |
| SR-App-Accept-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id` | frontend/src/features/screening/components/ScreeningDecisionPanel.tsx | exists | Accept confirm Modal "تأكيد قبول الطلب" |
| SR-App-Reject-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id` | frontend/src/features/screening/components/ScreeningDecisionPanel.tsx | exists | Reject confirm Modal with reason select |
| SR-App-Recorded-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id` | frontend/src/features/screening/components/RecordedDecision.tsx; features/screening/ScreeningDetailPage.tsx | exists | RecordedDecision `acceptTitle` banner after accept |
| SR-App-Rejected-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id` | frontend/src/features/screening/components/RecordedDecision.tsx | exists | RecordedDecision `rejectTitle` with reason |
| SR-App-Data-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id` | frontend/src/features/screening/components/ApplicationSectionsReview.tsx; features/screening/components/ScreeningAttachments.tsx | exists | "بيانات الطلب" tab |
| SR-App-Low-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id` | frontend/src/features/screening/components/ServiceScorePanel.tsx; features/screening/components/QualitativeInsightPanel.tsx | exists | `belowThreshold` marker, internal-nomination source, insight unavailable |
| SR-App-Later-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id` | frontend/src/features/screening/ScreeningDetailPage.tsx; features/screening/screening.content.ts | exists | Read-only "فُرز هذا الطلب سابقًا" notice with next-stage link |
| SR-App-NotFound-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id` | frontend/src/features/screening/ScreeningDetailPage.tsx; frontend/src/shared/components/PageLoadError.tsx | exists | 404 → `notFoundBody` |
| SR-Int-Awaiting-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/interview` | frontend/src/features/interviews/InterviewEvaluationPage.tsx; features/interviews/components/CommitteeResponseList.tsx | exists | Ticket awaiting slot; evaluation gated "بانتظار تأكيد موعد المقابلة" |
| SR-Int-ReschedReq-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/interview` | frontend/src/features/interviews/InterviewEvaluationPage.tsx; features/interviews/interviews.content.ts | exists | Applicant's "طلب المتقدم مواعيد أخرى" alert |
| SR-Int-Scheduled-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/interview` | frontend/src/features/interviews/InterviewEvaluationPage.tsx | exists | Gate "لم يحن موعد المقابلة بعد" |
| SR-Int-Evaluate-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/interview` | frontend/src/features/interviews/components/InterviewEvaluationForm.tsx | exists | Per-service rating form, recommendation, not-attended |
| SR-Int-NotAttend-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/interview` | frontend/src/features/interviews/components/InterviewEvaluationForm.tsx | exists | `didNotAttendDialog` confirm Modal |
| SR-Int-Reschedule-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/interview` | frontend/src/features/interviews/components/RescheduleDialog.tsx; features/interviews/components/InterviewSlotsField.tsx | exists | Reschedule Modal with new slots |
| SR-Int-NoShow-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/interview` | frontend/src/features/interviews/components/InterviewResultPanel.tsx; features/interviews/components/PostInterviewDecisionPanel.tsx | exists | `noShowTitle`: all members absent; reject or reschedule |
| SR-Int-Submitted-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/interview` | frontend/src/features/interviews/InterviewEvaluationPage.tsx; features/interviews/components/InterviewResultPanel.tsx | exists | "تم تسجيل تقييمك" + result not yet computed |
| SR-Int-Result-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/interview` | frontend/src/features/interviews/components/InterviewResultPanel.tsx; features/interviews/components/PostInterviewDecisionPanel.tsx | exists ? | App decides per service; design shows whole-request refer/reject buttons |
| SR-Int-NoPass-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/interview` | frontend/src/features/interviews/components/PostInterviewDecisionPanel.tsx | exists | `noPassTitle` "لا توجد خدمة ناجحة" |
| SR-Int-Refer-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/interview` | frontend/src/features/interviews/components/PostInterviewDecisionPanel.tsx | exists ? | App has one combined `decisionDialog`; no dedicated "تأكيد التحويل" dialog |
| SR-Int-Reject-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/interview` | frontend/src/features/interviews/components/PostInterviewDecisionPanel.tsx | exists ? | Reason chosen inline per service; design puts reason inside reject dialog |
| SR-Int-Forwarded-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/interview` | frontend/src/features/interviews/InterviewEvaluationPage.tsx; features/interviews/interviews.content.ts | exists | Recorded "حُوّل الطلب إلى لجنة الاعتماد" banner with link |
| SR-Com-Form-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/committee` | frontend/src/features/committee/CommitteeDecisionPage.tsx; frontend/src/shared/components/SequenceFormation.tsx; features/committee/committeeFormationCopy.ts | exists | Formation via shared SequenceFormation with template select |
| SR-Com-FormErrors-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/committee` | frontend/src/shared/components/SequenceFormation.tsx; features/committee/committee.content.ts | exists | `errorsHeading` "أكمل ما يلي قبل بدء التسلسل" |
| SR-Com-Vote-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/committee` | frontend/src/features/committee/components/MemberDecisionPanel.tsx; features/committee/components/ApprovalSequenceTimeline.tsx | exists | Current member's approve / changes / reject panel |
| SR-Com-NotTurn-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/committee` | frontend/src/features/committee/components/MemberDecisionPanel.tsx | exists | "ليس دورك حاليًا" branch |
| SR-Com-Approve-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/committee` | frontend/src/features/committee/components/MemberDecisionPanel.tsx | exists | Approve confirm Modal; last-mandatory-member copy |
| SR-Com-Reject-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/committee` | frontend/src/features/committee/components/MemberDecisionPanel.tsx | exists | Reject confirm Modal with reason |
| SR-Com-Changes-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/committee` | frontend/src/features/committee/components/MemberDecisionPanel.tsx | exists | Request-changes Modal, mandatory note |
| SR-Com-Modification-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/committee` | frontend/src/features/committee/CommitteeDecisionPage.tsx; features/committee/committee.content.ts | exists | "طلب تعديل قائم" alert with resubmit |
| SR-Com-Approved-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/committee` | frontend/src/features/committee/CommitteeDecisionPage.tsx; features/committee/components/BankDataGateCard.tsx | exists | Final approval banner; bank data awaiting applicant |
| SR-Com-BankReady-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/committee` | frontend/src/features/committee/components/BankDataGateCard.tsx | exists | Bank data complete branch |
| SR-Com-Rejected-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/committee` | frontend/src/features/committee/CommitteeDecisionPage.tsx; features/committee/committee.content.ts | exists | "رُفض الطلب نهائيًا" banner |
| SR-Agr-Gate-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/agreement` | frontend/src/features/agreements/AgreementPreparationPage.tsx; features/agreements/components/AgreementGateCard.tsx | exists | Gate: approval + bank data both required |
| SR-Agr-Data-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/agreement` | frontend/src/features/agreements/components/AgreementPreparationForm.tsx | exists | Data form + file upload; "خطوات الإعداد" stepper is design addition |
| SR-Agr-DataErrors-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/agreement` | frontend/src/features/agreements/components/AgreementPreparationForm.tsx | exists | End-before-start date validation error |
| SR-Agr-Signers-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/agreement` | frontend/src/shared/components/SequenceFormation.tsx; features/agreements/agreementFormationCopy.ts | exists | Signing sequence formation with e-signer flag |
| SR-Agr-Track-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/agreement` | frontend/src/features/agreements/components/SigningSequenceTimeline.tsx; features/agreements/components/SigningDecisionPanel.tsx; features/agreements/components/SendStatusCard.tsx | exists | Document view, timeline, your action, send status |
| SR-Agr-Sign-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/agreement` | frontend/src/features/agreements/components/SigningDecisionPanel.tsx | exists | E-sign confirm Modal with full-name field |
| SR-Agr-Approve-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/agreement` | frontend/src/features/agreements/components/SigningDecisionPanel.tsx | exists | "تأكيد المراجعة والموافقة" Modal |
| SR-Agr-Modify-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/agreement` | frontend/src/features/agreements/components/SigningDecisionPanel.tsx | exists | "طلب تعديل على الاتفاقية" Modal |
| SR-Agr-Modification-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/agreement` | frontend/src/features/agreements/AgreementPreparationPage.tsx; features/agreements/agreements.content.ts | exists | "طلب تعديل قائم" alert + resubmit button |
| SR-Agr-Sent-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/agreement` | frontend/src/features/agreements/components/SendStatusCard.tsx | exists | "أُرسلت الاتفاقية إلى المتقدم" |
| SR-Agr-Changes-v2 | 04 Staff request flow | `/expert-hub/internal/applications/:id/agreement` | frontend/src/features/agreements/AgreementPreparationPage.tsx; features/agreements/components/AgreementPreparationForm.tsx | exists | Applicant change-request alert + cancelled prior sequences |
| SR-Header-More-v2 | 04 Staff request flow | `/expert-hub/internal` | frontend/src/shared/components/ExpertHubMainHeader.tsx; frontend/src/shared/content/header.content.ts | exists | `overflowMenu` ButtonMenu "المزيد" |
| SR-Header-Account-v2 | 04 Staff request flow | `/expert-hub/internal` | frontend/src/shared/components/ExpertHubMainHeader.tsx; frontend/src/app/layouts/InternalLayout.tsx | exists | `AccountMenu` with nav items + logout |

## 5. Staff: assignment and service requests (42)

| Design file | Module | Route | Component file(s) | Status | Note |
| --- | --- | --- | --- | --- | --- |

| SRQ-List-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/service-requests` | frontend/src/features/serviceRequests/ServiceRequestsPage.tsx | exists | Filter bar + Table of requests. |
| SRQ-Filtered-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/service-requests` | frontend/src/features/serviceRequests/ServiceRequestsPage.tsx | exists | Active-filter chips + EmptyState (`empty.title` "لا توجد طلبات مطابقة"). |
| SRQ-Error-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/service-requests` | frontend/src/features/serviceRequests/ServiceRequestsPage.tsx | exists | ErrorState branch (`errors.loadTitle`) with retry. |
| SRQ-Detail-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/service-requests/:requestId` | frontend/src/features/serviceRequests/ServiceRequestDetailPage.tsx; frontend/src/features/serviceRequests/components/ServiceRequestDecisionPanel.tsx; frontend/src/features/serviceRequests/components/TrainerContextCard.tsx | exists | Pending request, `viewer.canDecide` shows approve/reject. |
| SRQ-Detail-Empty-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/service-requests/:requestId` | frontend/src/features/serviceRequests/ServiceRequestDetailPage.tsx | exists | `submittedEmpty` / `attachmentsEmpty` copy when no data/attachments. |
| SRQ-Approve-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/service-requests/:requestId` | frontend/src/features/serviceRequests/components/ServiceRequestDecisionPanel.tsx | exists | Approve dialog with addendum FileUploader (`approveDialog`). |
| SRQ-Approve-Errors-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/service-requests/:requestId` | frontend/src/features/serviceRequests/components/ServiceRequestDecisionPanel.tsx | exists | `errors['addendum-missing']` in approve dialog. |
| SRQ-Reject-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/service-requests/:requestId` | frontend/src/features/serviceRequests/components/ServiceRequestDecisionPanel.tsx | exists | Reject dialog, «سبب آخر» reveals `otherLabel` textarea. |
| SRQ-Reject-Errors-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/service-requests/:requestId` | frontend/src/features/serviceRequests/components/ServiceRequestDecisionPanel.tsx | exists | `errors['reason-missing']`. |
| SRQ-Approved-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/service-requests/:requestId` | frontend/src/features/serviceRequests/ServiceRequestDetailPage.tsx; frontend/src/features/serviceRequests/components/ServiceRequestDecisionPanel.tsx | exists | Success flash `approved` + recorded decision `approvedTitle`. |
| SRQ-Rejected-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/service-requests/:requestId` | frontend/src/features/serviceRequests/ServiceRequestDetailPage.tsx; frontend/src/features/serviceRequests/components/ServiceRequestDecisionPanel.tsx | exists | Flash `rejected` + recorded decision with internal reason. |
| SRQ-NoAgreement-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/service-requests/:requestId` | frontend/src/features/serviceRequests/components/ServiceRequestDecisionPanel.tsx | exists | `blocked['no-active-agreement']` warning Alert + record auto-rejection. |
| SRQ-NotAuthorized-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/service-requests/:requestId` | frontend/src/features/serviceRequests/components/ServiceRequestDecisionPanel.tsx | exists | `blocked['not-authorized']` when `!viewer.canDecide`. |
| SRQ-ActionFailed-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/service-requests/:requestId` | frontend/src/features/serviceRequests/ServiceRequestDetailPage.tsx | exists | `actionFailed` state renders `errors.actionFailed` Alert. |
| SRQ-NotFound-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/service-requests/:requestId` | frontend/src/features/serviceRequests/ServiceRequestDetailPage.tsx | exists | `phase === 'not-found'` → notFoundTitle + back link. |
| AS-Requests-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments` | frontend/src/features/assignments/AssignmentRequestsPage.tsx | exists | Requests Table with multi-request hint. |
| AS-Empty-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments` | frontend/src/features/assignments/AssignmentRequestsPage.tsx | exists | EmptyState branch "لا توجد طلبات إسناد". |
| AS-Error-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments` | frontend/src/features/assignments/AssignmentRequestsPage.tsx | exists | ErrorState branch with retry. |
| AS-New-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments/new` | frontend/src/features/assignments/NewAssignmentRequestPage.tsx | exists | Main options before `requestType` chosen (`form === null`). |
| AS-New-Errors-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments/new` | frontend/src/features/assignments/NewAssignmentRequestPage.tsx | exists ? | Inline field errors exist; «أكمل الحقول المطلوبة» summary block not found. |
| AS-New-Program-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments/new` | frontend/src/features/assignments/NewAssignmentRequestPage.tsx; frontend/src/features/assignments/FastPlanPicker.tsx | exists | Programme form linked to FAST plan via FastPlanPicker. |
| AS-New-FastClosed-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments/new` | frontend/src/features/assignments/NewAssignmentRequestPage.tsx; frontend/src/features/assignments/FastPlanPicker.tsx | exists | `fastRefusal === 'fast-plan-closed'` → `copy.fast.closed`. |
| AS-New-Event-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments/new` | frontend/src/features/assignments/NewAssignmentRequestPage.tsx | exists | `form === 'event'` branch (اسم الفعالية). |
| AS-New-Consultation-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments/new` | frontend/src/features/assignments/NewAssignmentRequestPage.tsx | exists | `form === 'consultation'` branch (موضوع الاستشارة). |
| AS-New-Nominees-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments/new` | frontend/src/features/assignments/NewAssignmentRequestPage.tsx | exists | Nominee section: `nomineeRefusal` / `nominees-exceed-headcount` Alert. |
| AS-New-Success-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments/new` | frontend/src/features/assignments/NewAssignmentRequestPage.tsx | exists | `created != null` → successTitle/successBody(reference). |
| AS-Match-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments/:requestId` | frontend/src/features/assignments/AssignmentMatchingPage.tsx; frontend/src/features/assignments/RequestDetailsPanel.tsx | exists | Before engine run: run button + manual search. |
| AS-Match-Ranked-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments/:requestId` | frontend/src/features/assignments/AssignmentMatchingPage.tsx | exists | Ranked candidates + excluded panel, partial pool selection. |
| AS-Match-Full-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments/:requestId` | frontend/src/features/assignments/AssignmentMatchingPage.tsx | exists | Pool complete, send-batch enabled. |
| AS-Pool-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments/:requestId` | frontend/src/features/assignments/AssignmentMatchingPage.tsx | exists | Sent pool, `viewer.canApprove` → decisionHeading accept/reject + ranking. |
| AS-Pool-Errors-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments/:requestId` | frontend/src/features/assignments/AssignmentMatchingPage.tsx | exists | `decisions-incomplete` and ranking errors. |
| AS-Pool-Decided-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments/:requestId` | frontend/src/features/assignments/AssignmentMatchingPage.tsx | exists | Outcome section (نتيجة المراجعة, backups). |
| AS-Pool-Rejected-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments/:requestId` | frontend/src/features/assignments/AssignmentMatchingPage.tsx | exists | Outcome `fullRejectionTitle` warning Alert. |
| AS-Match-Returned-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments/:requestId` | frontend/src/features/assignments/AssignmentMatchingPage.tsx | exists | `returnedTitle` info Alert. |
| AS-Match-NoAuth-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments/:requestId` | frontend/src/features/assignments/AssignmentMatchingPage.tsx | exists | `copy.notAuthorized` notice. |
| AS-Slot-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments/:requestId/slots/:slotNumber` | frontend/src/features/reRouting/SlotReRoutingPage.tsx | exists | Exhausted slot (`exhaustedTitle`), siblings, cycles, run engine. |
| AS-Slot-Ranked-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments/:requestId/slots/:slotNumber` | frontend/src/features/reRouting/SlotReRoutingPage.tsx | exists | Ranked slot candidates, pick 3. |
| AS-Slot-Awaiting-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments/:requestId/slots/:slotNumber` | frontend/src/features/reRouting/SlotReRoutingPage.tsx | exists | Cycle status awaitingApproval + requester decision. |
| AS-Slot-Decided-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments/:requestId/slots/:slotNumber` | frontend/src/features/reRouting/SlotReRoutingPage.tsx | exists | `decidedTitle` "اعتُمد المرشحون". |
| AS-Slot-Rejected-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments/:requestId/slots/:slotNumber` | frontend/src/features/reRouting/SlotReRoutingPage.tsx | exists | `fullRejectionTitle` "رُفضت القائمة الجديدة بالكامل". |
| AS-Slot-Stale-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments/:requestId/slots/:slotNumber` | frontend/src/features/reRouting/SlotReRoutingPage.tsx | exists | `errors.staleState` Alert. |
| AS-Slot-NoCycle-v2 | 05 Staff assignment/service requests | `/expert-hub/internal/assignments/:requestId/slots/:slotNumber` | frontend/src/features/reRouting/SlotReRoutingPage.tsx | exists | 404 → `errors.noCycleTitle` + back to request. |

## 6. Staff: content, agreements, trainers (67)

| Design file | Module | Route | Component file(s) | Status | Note |
| --- | --- | --- | --- | --- | --- |

| TRN-List-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/trainers | `frontend/src/features/trainerSearch/TrainerSearchPage.tsx` | exists | Trainer rows then speaker rows (J-04), resultsWithSpeakers count. |
| TRN-Filtered-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/trainers | `frontend/src/features/trainerSearch/TrainerSearchPage.tsx` | exists | EmptyState for filters matching nobody; active-filter chip row may differ. |
| TRN-Error-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/trainers | `frontend/src/features/trainerSearch/TrainerSearchPage.tsx` | exists | ErrorState with retry on load failure. |
| TRN-Profile-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/trainers/:trainerId | `frontend/src/features/trainerSearch/TrainerProfilePage.tsx` | exists | Design adds tab strip; app renders one untabbed screen by design (AC-1). |
| TRN-Eng-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/trainers/:trainerId (tab: السجل مع الأكاديمية) | `frontend/src/features/trainerSearch/TrainerProfilePage.tsx` | exists ? | Record-with-Academy panel exists; tab placement new (app deliberately untabbed). |
| TRN-Agr-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/trainers/:trainerId (tab: الاتفاقية) | `frontend/src/features/trainerSearch/TrainerProfilePage.tsx` | exists ? | Agreement panel exists; tab placement new. |
| TRN-Ratings-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/trainers/:trainerId (tab: التقييم) | `frontend/src/features/trainerSearch/TrainerProfilePage.tsx` | exists ? | Evaluation panel with last-sync and per-programme scores; tab placement new. |
| TRN-Docs-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/trainers/:trainerId (tab: المستندات) | `frontend/src/features/trainerSearch/TrainerProfilePage.tsx` | exists ? | Attachments panel + bankData panel (F-0301 only); tab placement new. |
| TRN-Idle-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/trainers/:trainerId | `frontend/src/features/trainerSearch/TrainerProfilePage.tsx` | exists | fileStatus === 'idle' renders idleNote under RecordHead. |
| TRN-Suspended-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/trainers/:trainerId | `frontend/src/features/trainerSearch/TrainerProfilePage.tsx` | exists | Suspended file-status tag in RecordHead. |
| TRN-Manual-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/trainers/:trainerId | `frontend/src/features/trainerSearch/TrainerProfilePage.tsx` (file-status control, RUN-025) | exists | Manual status saved → copy.saved alert; «مضبوطة يدويًا» tag. |
| TRN-StatusError-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/trainers/:trainerId | `frontend/src/features/trainerSearch/TrainerProfilePage.tsx` (file-status control) | exists | 409 → copy.conflict error alert. |
| TRN-Card-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/trainers/:trainerId | `frontend/src/features/trainerSearch/components/IdentityCardPanel.tsx`, `frontend/src/features/trainerSearch/identityCardPdf.ts` | exists ? | Inline panel, not dialog; PDF export now works (P-387), "unavailable" copy obsolete. |
| TRN-NotFound-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/trainers/:trainerId | `frontend/src/features/trainerSearch/TrainerProfilePage.tsx` | exists | 404 → errors.notFoundTitle/Body. |
| TRN-Bios-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/trainers/bios | `frontend/src/features/trainerSearch/BioReviewPage.tsx` | exists | Pending bios, CV-suggested tag, current approved bio shown. |
| TRN-Bio-Return-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/trainers/bios | `frontend/src/features/trainerSearch/BioReviewPage.tsx` | exists ? | Return reason is an inline Textarea in the card, not a dialog. |
| TRN-Bio-ReturnError-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/trainers/bios | `frontend/src/features/trainerSearch/BioReviewPage.tsx` | exists | Empty note → noteRequired error (inline, not dialog). |
| TRN-Bio-Approved-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/trainers/bios | `frontend/src/features/trainerSearch/BioReviewPage.tsx` | exists | content.approved(name) success alert; card leaves list. |
| TRN-Bio-Conflict-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/trainers/bios | `frontend/src/features/trainerSearch/BioReviewPage.tsx` | exists | 409 → content.conflict alert. |
| TRN-Bios-Empty-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/trainers/bios | `frontend/src/features/trainerSearch/BioReviewPage.tsx` | exists | EmptyState when no pending bios. |
| TRN-Bios-Error-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/trainers/bios | `frontend/src/features/trainerSearch/BioReviewPage.tsx` | exists | ErrorState with retry. |
| TRN-Speakers-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/speakers | `frontend/src/features/speakers/SpeakersPage.tsx` | exists | Table with search and Pagination. |
| TRN-Speakers-NoResults-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/speakers | `frontend/src/features/speakers/SpeakersPage.tsx` | exists | copy.noResults EmptyState for a search matching nobody. |
| TRN-Speakers-Empty-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/speakers | `frontend/src/features/speakers/SpeakersPage.tsx` | exists | copy.empty EmptyState with add-speaker action. |
| TRN-Speakers-Error-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/speakers | `frontend/src/features/speakers/SpeakersPage.tsx` | exists | ErrorState with retry. |
| TRN-Speaker-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/speakers/:speakerId | `frontend/src/features/speakers/SpeakerDetailPage.tsx` | exists | Detail panels incl. participations placeholder. |
| TRN-Speaker-Created-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/speakers/:speakerId | `frontend/src/features/speakers/SpeakerDetailPage.tsx` | exists | Nav state speakerSaved='created' → success.created alert. |
| TRN-Speaker-New-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/speakers/new | `frontend/src/features/speakers/SpeakerFormPage.tsx` | exists | Create mode of the form. |
| TRN-Speaker-Errors-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/speakers/new | `frontend/src/features/speakers/SpeakerFormPage.tsx`, `frontend/src/features/applications/components/ApplicationErrorSummary.tsx` | exists | Error summary + field errors for required Arabic names. |
| TRN-Speaker-Duplicate-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/speakers/new | `frontend/src/features/speakers/SpeakerFormPage.tsx` | exists | 409 duplicate-name → duplicate alert with add-anyway. |
| TRN-Speaker-Edit-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/speakers/:speakerId/edit | `frontend/src/features/speakers/SpeakerFormPage.tsx` | exists | Edit mode with current photo / remove photo. |
| TRN-Speaker-Unsaved-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/speakers/:speakerId/edit | `frontend/src/features/speakers/SpeakerFormPage.tsx` | exists | useBlocker → unsaved-changes Modal. |
| TRN-Speaker-NotFound-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/speakers/:speakerId | `frontend/src/features/speakers/SpeakerDetailPage.tsx` | exists | 404 → errors.notFoundTitle/Body. |
| AGR-List-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/agreements | `frontend/src/features/agreementLifecycle/AgreementsPage.tsx` | exists | Table with status/expiry filters and near-expiry count. |
| AGR-Filtered-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/agreements | `frontend/src/features/agreementLifecycle/AgreementsPage.tsx` | exists | No-match EmptyState under active filters. |
| AGR-Error-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/agreements | `frontend/src/features/agreementLifecycle/AgreementsPage.tsx` | exists | Load-failure error state with retry. |
| AGR-Detail-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/agreements/:agreementId | `frontend/src/features/agreementLifecycle/AgreementDetailPage.tsx`, `frontend/src/features/agreementLifecycle/components/AgreementActionsPanel.tsx` | exists | Active agreement: details, signing sequence, history, actions. |
| AGR-Renew-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/agreements/:agreementId | `frontend/src/features/agreementLifecycle/components/AgreementActionsPanel.tsx` | exists | Renew confirmation Modal (3-year term). |
| AGR-Renewed-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/agreements/:agreementId | `frontend/src/features/agreementLifecycle/AgreementDetailPage.tsx`, `frontend/src/features/agreementLifecycle/components/AgreementActionsPanel.tsx` | exists | «تم تجديد الاتفاقية» alert; history row added. |
| AGR-Suspend-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/agreements/:agreementId | `frontend/src/features/agreementLifecycle/components/AgreementActionsPanel.tsx` | exists | Suspend confirmation Modal. |
| AGR-Suspended-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/agreements/:agreementId | `frontend/src/features/agreementLifecycle/AgreementDetailPage.tsx`, `frontend/src/features/agreementLifecycle/components/AgreementActionsPanel.tsx` | exists | Suspended: reactivate + end actions only. |
| AGR-Reactivate-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/agreements/:agreementId | `frontend/src/features/agreementLifecycle/components/AgreementActionsPanel.tsx` | exists | reactivateDialog Modal (viewer.canReactivate). |
| AGR-End-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/agreements/:agreementId | `frontend/src/features/agreementLifecycle/components/AgreementActionsPanel.tsx` | exists | End Modal with final-decision acknowledgement. |
| AGR-Ended-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/agreements/:agreementId | `frontend/src/features/agreementLifecycle/AgreementDetailPage.tsx`, `frontend/src/features/agreementLifecycle/components/AgreementActionsPanel.tsx` | exists | Ended: «لا تتوفّر إجراءات» in actions panel. |
| AGR-Expired-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/agreements/:agreementId | `frontend/src/features/agreementLifecycle/components/AgreementActionsPanel.tsx` | exists | Expired: viewer flags allow renew only. |
| AGR-NotStarted-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/agreements/:agreementId | `frontend/src/features/agreementLifecycle/AgreementDetailPage.tsx`, `frontend/src/features/agreementLifecycle/components/AgreementActionsPanel.tsx` | exists | Not-started status; suspend + end only. |
| AGR-ActionFailed-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/agreements/:agreementId | `frontend/src/features/agreementLifecycle/components/AgreementActionsPanel.tsx` | exists | «تعذّر تنفيذ الإجراء» error alert. |
| AGR-NotFound-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/agreements/:agreementId | `frontend/src/features/agreementLifecycle/AgreementDetailPage.tsx` | exists | Not-found state on 404. |
| AGR-Template-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/agreements/template | `frontend/src/features/agreementLifecycle/AgreementTemplatePage.tsx` | exists | Fixed text + merge-field table, linked services. |
| AGR-Template-Errors-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/agreements/template | `frontend/src/features/agreementLifecycle/AgreementTemplatePage.tsx` | exists | Validation: text required, every merge field named. |
| AGR-Template-Saved-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/agreements/template | `frontend/src/features/agreementLifecycle/AgreementTemplatePage.tsx` | exists | «تم حفظ النموذج» success alert. |
| CT-Queue-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/submissions | `frontend/src/features/submissions/SubmissionQueuePage.tsx` | exists | Pending submissions list with no-SLA warning. |
| CT-Queue-Empty-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/submissions | `frontend/src/features/submissions/SubmissionQueuePage.tsx` | exists | EmptyState when nothing awaits approval. |
| CT-Queue-Error-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/submissions | `frontend/src/features/submissions/SubmissionQueuePage.tsx`, `frontend/src/shared/components/PageLoadError.tsx` | exists | phase 'error' → PageLoadError with retry. |
| CT-Review-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/submissions/:submissionId | `frontend/src/features/submissions/SubmissionReviewPage.tsx`, `frontend/src/features/submissions/components/SubmissionRounds.tsx` | exists | Material, round 1 awaiting decision, sync status, decision panel. |
| CT-Changes-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/submissions/:submissionId | `frontend/src/features/submissions/SubmissionReviewPage.tsx` | exists | Request-new-version opens inline note Textarea. |
| CT-Changes-Error-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/submissions/:submissionId | `frontend/src/features/submissions/SubmissionReviewPage.tsx` | exists | Empty note → «الملاحظة مطلوبة» error. |
| CT-Approved-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/submissions/:submissionId | `frontend/src/features/submissions/SubmissionReviewPage.tsx` | exists | Material approved → sync-pending alert and status. |
| CT-Requested-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/submissions/:submissionId | `frontend/src/features/submissions/SubmissionReviewPage.tsx` | exists | «أُرسلت الملاحظة» alert; round marked new version requested. |
| CT-Content-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/submissions/:submissionId | `frontend/src/features/submissions/SubmissionReviewPage.tsx`, `frontend/src/features/submissions/components/SubmissionRounds.tsx` | exists | Service-content kind, round 2, legacy round without file. |
| CT-Content-Approved-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/submissions/:submissionId | `frontend/src/features/submissions/SubmissionReviewPage.tsx` | exists | Content approved → «حُفظ المحتوى داخل المنصة» alert. |
| CT-ActionFailed-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/submissions/:submissionId | `frontend/src/features/submissions/SubmissionReviewPage.tsx` | exists | Decision failure «تعذّر تنفيذ الإجراء» alert. |
| CT-NotFound-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/submissions/:submissionId | `frontend/src/features/submissions/SubmissionReviewPage.tsx`, `frontend/src/shared/components/PageLoadError.tsx` | exists | 404 → errors.notFoundTitle/Body. |
| ENT-List-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/entitlements | `frontend/src/features/entitlements/InternalEntitlementsPage.tsx` | exists | Register table, linkage chips, hidden-from-trainer row note. |
| ENT-Unlinked-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/entitlements | `frontend/src/features/entitlements/InternalEntitlementsPage.tsx` | exists | «غير المكتملة الربط فقط» toggle filters incomplete links. |
| ENT-Empty-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/entitlements | `frontend/src/features/entitlements/InternalEntitlementsPage.tsx` | exists | EmptyState for no matching records. |
| ENT-Error-v2 | 06 Staff content/agreements/trainers | /expert-hub/internal/entitlements | `frontend/src/features/entitlements/InternalEntitlementsPage.tsx` | exists | ErrorState with retry. |

## 7. Staff (R- set) — confirm still current before building (11)

| Design file | Module | Route | Component file(s) | Status | Note |
| --- | --- | --- | --- | --- | --- |

| R-Dashboard | 07 Staff R-set | `/expert-hub/internal` | frontend/src/features/internal/InternalDashboardPage.tsx; frontend/src/features/internal/components/DashboardWorkQueue.tsx; frontend/src/features/internal/components/SlaPerformance.tsx | exists ? | R-set: needs confirmation. Greeting/expiring-agreements layout differs from current dashboard. |
| R-Applicants-Board | 07 Staff R-set | `/expert-hub/internal/applications` | frontend/src/features/internal/ApplicationInboxPage.tsx; frontend/src/features/internal/components/InboxList.tsx | new state only | R-set: needs confirmation. No board/kanban view in inbox today. |
| R-Applicants-Table | 07 Staff R-set | `/expert-hub/internal/applications` | frontend/src/features/internal/ApplicationInboxPage.tsx; frontend/src/features/internal/components/InboxList.tsx | exists ? | R-set: needs confirmation. Bulk select/assign-owner/board toggle likely absent. |
| R-Applicant | 07 Staff R-set | `/expert-hub/internal/applications/:id` | frontend/src/features/screening/ScreeningDetailPage.tsx; frontend/src/features/screening/components/ServiceScorePanel.tsx; frontend/src/features/screening/components/ScreeningDecisionPanel.tsx | exists ? | R-set: needs confirmation. Score tab exists; stage stepper/activity-log tab not found. |
| R-Applicant-Data | 07 Staff R-set | `/expert-hub/internal/applications/:id` | frontend/src/features/screening/ScreeningDetailPage.tsx; frontend/src/features/screening/components/ApplicationSectionsReview.tsx | exists ? | R-set: needs confirmation. Application-data tab inside screening Tabs. |
| R-Trainers | 07 Staff R-set | `/expert-hub/internal/trainers` | frontend/src/features/trainerSearch/TrainerSearchPage.tsx | exists ? | R-set: needs confirmation. Facet sidebar/sort layout differs. |
| R-Trainer | 07 Staff R-set | `/expert-hub/internal/trainers/:trainerId` | frontend/src/features/trainerSearch/TrainerProfilePage.tsx; frontend/src/features/trainerSearch/components/IdentityCardPanel.tsx | exists ? | R-set: needs confirmation. Current page deliberately untabbed (J-15 AC-1). |
| R-Trainer-Confirmed | 07 Staff R-set | `/expert-hub/internal/trainers/:trainerId` | frontend/src/features/trainerSearch/TrainerProfilePage.tsx | new state only ? | R-set: needs confirmation. No engagements tab/confirmed split; only «السجل مع الأكاديمية». |
| R-Trainer-Past | 07 Staff R-set | `/expert-hub/internal/trainers/:trainerId` | frontend/src/features/trainerSearch/TrainerProfilePage.tsx | new state only ? | R-set: needs confirmation. No past-engagements tab; only flat record list. |
| R-Matching | 07 Staff R-set | `/expert-hub/internal/assignments/:requestId` | frontend/src/features/assignments/AssignmentMatchingPage.tsx | exists ? | R-set: needs confirmation. Same flow as AS-Match-Ranked; layout differs. |
| R-Matching-Full | 07 Staff R-set | `/expert-hub/internal/assignments/:requestId` | frontend/src/features/assignments/AssignmentMatchingPage.tsx | exists ? | R-set: needs confirmation. Same as AS-Match-Full; "rerun matching" button not found. |

## 8. Admin and notifications (33)

| Design file | Module | Route | Component file(s) | Status | Note |
| --- | --- | --- | --- | --- | --- |

| ADM-Perm-v2 | 08 Admin & notifications | `/expert-hub/internal/access/permissions` | frontend/src/features/access/PermissionMatrixPage.tsx; frontend/src/features/access/AccessAreaNav.tsx | exists | Per-capability matrix, draft notice, audit log. |
| ADM-Perm-Search-v2 | 08 Admin & notifications | `/expert-hub/internal/access/permissions` | frontend/src/features/access/PermissionMatrixPage.tsx | exists | Search across capabilities (`searchScopeNote`). |
| ADM-Perm-Empty-v2 | 08 Admin & notifications | `/expert-hub/internal/access/permissions` | frontend/src/features/access/PermissionMatrixPage.tsx | exists | `matrix.empty` "لا توجد صلاحيات مطابقة للبحث". |
| ADM-Perm-Failed-v2 | 08 Admin & notifications | `/expert-hub/internal/access/permissions` | frontend/src/features/access/PermissionMatrixPage.tsx | exists | `errors.actionFailed` Alert above matrix. |
| ADM-Perm-Error-v2 | 08 Admin & notifications | `/expert-hub/internal/access/permissions` | frontend/src/features/access/PermissionMatrixPage.tsx | exists | Load ErrorState (`errors.loadTitle`) with retry. |
| ADM-Users-v2 | 08 Admin & notifications | `/expert-hub/internal/access/users` | frontend/src/features/access/UserRoleAssignmentPage.tsx | exists | User list, roles, assign form, FAST data, audit. |
| ADM-Users-Assign-v2 | 08 Admin & notifications | `/expert-hub/internal/access/users` | frontend/src/features/access/UserRoleAssignmentPage.tsx | exists | Centre coordinator role reveals centre Select. |
| ADM-Users-ScopeError-v2 | 08 Admin & notifications | `/expert-hub/internal/access/users` | frontend/src/features/access/UserRoleAssignmentPage.tsx | exists | `errors.scopeRequired`. |
| ADM-Users-Already-v2 | 08 Admin & notifications | `/expert-hub/internal/access/users` | frontend/src/features/access/UserRoleAssignmentPage.tsx | exists | `errors.alreadyAssigned`. |
| ADM-Users-NoRoles-v2 | 08 Admin & notifications | `/expert-hub/internal/access/users` | frontend/src/features/access/UserRoleAssignmentPage.tsx | exists | `noRoles` + `fastNever` (FAST data not yet read). |
| ADM-Users-Empty-v2 | 08 Admin & notifications | `/expert-hub/internal/access/users` | frontend/src/features/access/UserRoleAssignmentPage.tsx | exists | `users.empty` "لا يوجد مستخدمون مطابقون". |
| ADM-Users-Error-v2 | 08 Admin & notifications | `/expert-hub/internal/access/users` | frontend/src/features/access/UserRoleAssignmentPage.tsx | exists | Load ErrorState with retry. |
| ADM-NMatrix-v2 | 08 Admin & notifications | `/expert-hub/internal/notifications/matrix` | frontend/src/features/notifications/NotificationMatrixPage.tsx; frontend/src/features/notifications/NotificationsAreaNav.tsx | exists | Event → template → audience per capability. |
| ADM-NMatrix-NoTemplates-v2 | 08 Admin & notifications | `/expert-hub/internal/notifications/matrix` | frontend/src/features/notifications/NotificationMatrixPage.tsx | exists | `noTemplatesTitle` notice linking to templates. |
| ADM-NMatrix-Errors-v2 | 08 Admin & notifications | `/expert-hub/internal/notifications/matrix` | frontend/src/features/notifications/NotificationMatrixPage.tsx | exists | `errors.templateNotApproved` routing error. |
| ADM-NMatrix-Error-v2 | 08 Admin & notifications | `/expert-hub/internal/notifications/matrix` | frontend/src/features/notifications/NotificationMatrixPage.tsx | exists | Load ErrorState with retry. |
| ADM-Templates-v2 | 08 Admin & notifications | `/expert-hub/internal/notifications/templates` | frontend/src/features/notifications/NotificationTemplatesPage.tsx | exists | Template list with approve/edit. |
| ADM-Templates-Edit-v2 | 08 Admin & notifications | `/expert-hub/internal/notifications/templates` | frontend/src/features/notifications/NotificationTemplatesPage.tsx | exists | Bilingual template editor panel. |
| ADM-Templates-Errors-v2 | 08 Admin & notifications | `/expert-hub/internal/notifications/templates` | frontend/src/features/notifications/NotificationTemplatesPage.tsx | exists | `errors.codeRequired` etc. |
| ADM-Templates-ReadOnly-v2 | 08 Admin & notifications | `/expert-hub/internal/notifications/templates` | frontend/src/features/notifications/NotificationTemplatesPage.tsx | exists | `readOnlyNotice`; no edit/approve actions. |
| ADM-Templates-Empty-v2 | 08 Admin & notifications | `/expert-hub/internal/notifications/templates` | frontend/src/features/notifications/NotificationTemplatesPage.tsx | exists | `templates.empty` "لا توجد قوالب بعد". |
| ADM-SLA-v2 | 08 Admin & notifications | `/expert-hub/internal/sla` | frontend/src/features/notifications/SlaConsolePage.tsx | exists | SLA table across capabilities. |
| ADM-SLA-Edit-v2 | 08 Admin & notifications | `/expert-hub/internal/sla` | frontend/src/features/notifications/SlaConsolePage.tsx | exists | Edit duration/unit/reminders form. |
| ADM-SLA-Reminders-v2 | 08 Admin & notifications | `/expert-hub/internal/sla` | frontend/src/features/notifications/SlaConsolePage.tsx | exists | Record-derived SLA (`recordDerived`): reminders only. |
| ADM-SLA-Errors-v2 | 08 Admin & notifications | `/expert-hub/internal/sla` | frontend/src/features/notifications/SlaConsolePage.tsx | exists | `durationPositive` / `reminderWithinDuration` errors. |
| ADM-Log-v2 | 08 Admin & notifications | `/expert-hub/internal/notifications/log` | frontend/src/features/notifications/NotificationLogPage.tsx | exists | Filters + log Table. |
| ADM-Log-Filtered-v2 | 08 Admin & notifications | `/expert-hub/internal/notifications/log` | frontend/src/features/notifications/NotificationLogPage.tsx | exists | Active-filter chips (`activeHeading`), status=failed. |
| ADM-Log-Empty-v2 | 08 Admin & notifications | `/expert-hub/internal/notifications/log` | frontend/src/features/notifications/NotificationLogPage.tsx | exists | `log.empty` "لا توجد سجلات مطابقة". |
| ADM-Log-Error-v2 | 08 Admin & notifications | `/expert-hub/internal/notifications/log` | frontend/src/features/notifications/NotificationLogPage.tsx | exists | Load ErrorState with retry. |
| ADM-Inbox-v2 | 08 Admin & notifications | `/expert-hub/internal/my-notifications` | frontend/src/features/notifications/MyNotificationsPage.tsx; frontend/src/features/notifications/notificationInbox.ts | exists | Staff shell renders same page as `/notifications`. |
| ADM-Inbox-Empty-v2 | 08 Admin & notifications | `/expert-hub/internal/my-notifications` | frontend/src/features/notifications/MyNotificationsPage.tsx | exists | EmptyState "لا توجد إشعارات بعد". |
| ADM-Inbox-Loading-v2 | 08 Admin & notifications | `/expert-hub/internal/my-notifications` | frontend/src/features/notifications/MyNotificationsPage.tsx | exists | `<Loading variant="skeleton" lines={4}>`. |
| ADM-Inbox-Error-v2 | 08 Admin & notifications | `/expert-hub/internal/my-notifications` | frontend/src/features/notifications/MyNotificationsPage.tsx | exists | ErrorState with retry. |

## Summary

| Module | Screens | exists | exists ? | new state only | new screen | not found |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1. Public | 32 | 30 | 2 | 0 | 0 | 0 |
| 2. Join request | 37 | 35 | 1 | 1 | 0 | 0 |
| 3. Trainer portal | 87 | 85 | 1 | 1 ? | 0 | 0 |
| 4. Staff: request flow | 56 | 53 | 3 | 0 | 0 | 0 |
| 5. Staff: assignment and service requests | 42 | 41 | 1 | 0 | 0 | 0 |
| 6. Staff: content, agreements, trainers | 67 | 61 | 6 | 0 | 0 | 0 |
| 7. Staff (R- set) | 11 | 0 | 8 | 3 (2 ?) | 0 | 0 |
| 8. Admin and notifications | 33 | 33 | 0 | 0 | 0 | 0 |
| **Total** | **365** | **338** | **22** | **5** | **0** | **0** |

- **Screens that exist: 360** (338 certain, 22 uncertain).
- **New screens: 0.** Every design maps to a route the app already has; no new route is needed.
- **Missing states: 5**, two of them certain:
  - `J-Review-Guest-v2`: the review step has no «سجّل الدخول لتقديم طلبك» panel; a guest sees the normal submit button.
  - `R-Applicants-Board` (R-set): the application inbox has no board/kanban view.
  - `TR-App-Draft-v2` ?: a draft opens the form at `/applications/new`; the detail page has no draft branch with «أكمل الطلب».
  - `R-Trainer-Confirmed` ?, `R-Trainer-Past` ? (R-set): the staff trainer profile has no confirmed/past engagement split.

### Exists, but not a pure restyle

These screens are counted as `exists`, but the design changes structure or interaction,
and several reverse a recorded ruling. Each needs a decision before it is built.

| Area | Design | App today | Screens |
| --- | --- | --- | --- |
| Staff trainer profile | Tab strip (overview, record, agreement, rating, documents) | One untabbed screen on purpose — J-15 AC-1, comment in `TrainerProfilePage.tsx` | TRN-Eng/Agr/Ratings/Docs, R-Trainer* |
| Post-interview decision | One decision for the whole request; separate refer and reject dialogs, reason inside the reject dialog | Decision per service, reasons inline, one combined `decisionDialog` | SR-Int-Result/Refer/Reject |
| Bio return | Reason in a dialog | Inline textarea in the bio card | TRN-Bio-Return |
| Identity card | Dialog, «التصدير غير متاح» | Inline panel; PDF export works since P-387 (design is out of date) | TRN-Card |
| Trainer home | «بانتظارك» to-do list (offers, agreement, slot, material, draft) | No such section; no copy for it | TR-Home, TR-Header-Account |
| My engagements | Offers / confirmed / past as tabs; past as a table | Stacked sections; past as cards | TR-Eng-* |
| Engagement detail | Tabs: plan, enrolment, attendance, evaluations | Stacked sections | TR-Eng-Detail-* |
| Application detail | Sync status inside the action card | Separate `SyncBanner` | TR-App-Active |
| Staff application record | Stage stepper «مراحل الطلب»; agreement setup stepper «خطوات الإعداد» | Stepper exists on the trainer side only | SR-App-*, SR-Agr-* |
| Directory filter | Specialty filter | `DirectoryFilterBar` has a specialty `Select`, but a page comment says the API refuses `specialty` (400) — verify which is current | TR-Directory-Filters |
| New assignment request | «أكمل الحقول المطلوبة» error summary | Inline field errors only | AS-New-Errors |
| R-set (module 07) | Greeting dashboard, bulk «assign to owner», activity-log tab, «re-run matching» | None of these exist | R-* |

### Shared code touched by many screens

- `frontend/src/shared/components/ExpertHubMainHeader.tsx` — every header state
  (TR-Header-Account, SR-Header-More, SR-Header-Account) and every page's chrome.
- `frontend/src/shared/components/SequenceFormation.tsx` — committee formation
  (SR-Com-Form) and agreement signer formation (SR-Agr-Signers).
- `frontend/src/features/applications/NewApplicationPage.tsx` — all of module 02,
  including the nomination screens through `NominationFormPage`.

### Changed after 2026-10-28

The design was last updated on 28 Oct. These rendering files changed after that date and
must keep that later behaviour when restyled:

| File | Screens that render through it |
| --- | --- |
| `frontend/src/features/applications/NewApplicationPage.tsx` | All of module 02 |
| `frontend/src/features/assignments/AssignmentMatchingPage.tsx` | AS-Match-*, AS-Pool-*, R-Matching* |
| `frontend/src/features/trainerSearch/components/IdentityCardPanel.tsx` | TRN-Card (PDF export, P-387) |
| `frontend/src/shared/components/ExpertHubMainHeader.tsx` | Every screen's header |
| `frontend/src/app/auth/AuthProvider.tsx` | Sign-in screens (no visual change) |

### Open points

- **Module 07 (R- set)** is flagged in the inventory as "confirm still current before
  building". It overlaps modules 04–06 and contradicts J-15 AC-1 (tabbed trainer profile).
- The rulings the design reverses (table above) need an owner decision first.
