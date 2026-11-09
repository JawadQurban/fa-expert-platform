# Expert Hub redesign — implementation plan

**Status: Phase 2 done on `redesign/expert-hub-shared` (2026-11-08). Phase 3 (modules) in progress.** Owner approved with every owner decision built as its safe visual part ("start it for all").

Inputs: the design pack in `expert-hub-design/` (last updated 2026-10-28) and
[`screen-map.md`](screen-map.md). Seven modules are planned (01–06, 08). Module 07
(R- set) is out of scope. Each module plan was written by its own planning agent and
merged here. This document keeps the per-module screen tables. Shared changes are
deduplicated into one section, and owner decisions are collected in one place.

## How the phases use this document

- **Phase 2 — shared changes (lead, sequential).** Branch `redesign/expert-hub-shared`
  from the current head (`a83bb14`). It does every item in [Shared changes](#shared-changes)
  (S1–S13), then runs build and tests, then commits. After that, no module agent touches
  any file named in that section.
- **Phase 3 — modules (parallel, at most 4 at a time).** Each module agent works on
  `redesign/expert-hub-<module>`, branched from `redesign/expert-hub-shared`, in its own
  worktree. It may edit **only** the files in its module's *Module file list* (below).
  No file appears in two modules' lists; this was checked. It makes one commit per
  screen. If a screen needs a shared-file change, it skips that screen and reports it.
- **Owner decisions.** Every row under [Owner decisions](#owner-decisions) is built as
  its **safe visual part only** (the last column of each module's table), unless you
  rule otherwise before Phase 3.

## Rules every phase follows

- Edit existing components. Never rebuild a page that exists.
- Keep business logic, API calls, data fetching, state, validation, permissions and
  routes exactly as they are. Change only layout, markup, styles, copy (Arabic and
  English together) and icons.
- Missing states are added as variants of the existing component, wired to conditions
  that already exist.
- Use FADS tokens and `@ds` components only: no hard-coded values, and logical CSS
  properties only. Keep our logo and icon set. Reuse
  `frontend/src/assets/icons/background pattern.svg` for the brand heroes (decorative,
  `aria-hidden`).
- Files changed after 2026-10-28 keep their later behaviour:
  - `NewApplicationPage.tsx`
  - `AssignmentMatchingPage.tsx` (P-388, BUG-039)
  - `IdentityCardPanel.tsx` (PDF export, P-387)
  - `ExpertHubMainHeader.tsx`
  - `AuthProvider.tsx`
- **`frontend/src/design-system/` is not changed in Phase 2 or 3.** By project rule,
  a design-system change is its own task: one component per session, verified against
  the official Platforms Code Figma node, with regression checks on every screen that
  uses it. Where the design needs something FADS lacks, the module uses the interim
  mapping given in [Design-system gaps](#design-system-gaps), and the gap is listed for
  a later DS task.

## Shared changes

Done by the lead in Phase 2, in this order. All of them are opt-in variants or
restyles. Behaviour and props that exist today are kept, so pages that do not opt in
are unaffected. For each restyle of a widely used component, the regression check is
listed.

| # | Shared file(s) | Change | Needed by |
|---|---|---|---|
| S1 | `shared/workspace/PageHead.tsx` + `.module.css` | **Brand page hero**, an opt-in `tone="brand"`:<br>• `--fads-ref-primary-800` surface, radius lg, background-pattern layer<br>• eyebrow `--fads-ref-primary-200`, white h1, lead `--fads-ref-primary-100`<br>• on-brand actions slot, breadcrumbs rendered above<br>• optional `strip` slot (status line / KPI tiles ≤5 / labelled meta `dl` / "now" line), wrapping at 640px<br>Keeps the `titleId` focus target. Must also work outside `WorkspacePage` (public and portal pages). | 01, 02, 03 (81 of 87), 04, 05, 06, 08 |
| S2 | `shared/workspace/RecordHead.tsx` + `.module.css` | **Brand record hero**, opt-in:<br>• `eyebrow`, XL avatar ringed on dark<br>• status tag + SLA chip on the end side<br>• labelled meta (`{label, value}`, alongside today's `ReactNode[]`)<br>• optional slots: `stats` (icon stat tiles), `facts` (3–4 icon cells / meta strip), `rule` (pool-rule strip, `is-lead`) | 04, 05, 06 |
| S3 | `shared/workspace/Panel.tsx` + `.module.css` | Card look:<br>• header with an icon tile (36px, primary-50) and a bottom rule; count/actions in the header<br>• optional toolbar band and footer band (body-bg, top rule)<br>Restyle only, since `icon`/`actions` already exist. Regression: every page using `Panel`. | 04, 05, 06 |
| S4 | `shared/components/SystemMessage.tsx`, `shared/components/PageLoadError.tsx` (+ `.module.css`) | **Result card**:<br>• centred card with a tinted icon (`ItemIcon contained`, tone success/info/warning/error), h1, body, actions row (`action` may be the primary)<br>• `SystemMessage`: add `tone`; the big 403/404 numeral becomes opt-in<br>• `PageLoadError`: optional `breadcrumbs` slot, and an **in-page** variant that renders under the page's own hero and tabs instead of replacing the page<br>Regression: about 34 pages plus `ComingSoonPage`. | 01, 02, 03, 04, 05, 06, 08 |
| S5 | `shared/components/ExpertHubMainHeader.tsx`, `ExpertHubHeader.module.css`, `shared/content/header.content.ts` | Menus:<br>• an icon per item in «المزيد» and the account menu (`MenuListItem icon`)<br>• a user band (initials avatar + name) at the top of the account menu<br>• logout in its own end group after a divider<br>The account-menu gradient becomes flat `--fads-ref-primary-800`, and logout's danger tone waits for a DS gap. Post-10-28 behaviour kept. | 01, 03, 04 |
| S6 | Footer (`ExpertHubShell` / DS `Footer` usage) | Compare with the design footer (ملخص / روابط مهمة / الاتصال والدعم). Change the app-side composition only if it differs; DS `Footer` is not changed. | all |
| S7 | `shared/components/ActiveFilterChips.tsx` + `.module.css` | Full-width band under the toolbar:<br>• label «التصفية النشطة:»<br>• pill chips (primary-50/100) with ×<br>• optional end-aligned «مسح التصفية» (`clearLabel` / `onClearAll`) | 05, 06, 08 |
| S8 | New `shared/workspace/SectionTabs.tsx` + `.module.css` | Route-link section nav (`aria-current` on the active link) for trainer DB / speakers / bios (06) and the access and notifications area navs (08). It replaces the two feature-local area-nav styles. DS `Tabs` is an in-page tablist with no `href`, so it does not fit. The pill look is drawn with existing tokens (see G4). | 06, 08 |
| S9 | New `shared/workspace/NoteList.tsx` + `.module.css` | Icon-note tile grid (1/2/3 columns, `warn` tone via `--fads-sys-alert-bg-tinted-warning`), used by both access and notifications. | 08 |
| S10 | `features/notifications/MyNotificationsPage.tsx` + `.module.css` | Used by the trainer page (`/notifications`) and the staff page (`/internal/my-notifications`):<br>• brand hero (S1), wide container<br>• one inbox card with ruled rows: icon tile, subject + «جديد» Tag (`information`), body, `<time>`<br>• new rows: primary-25 fill + 3px inline-start accent<br>• loading, empty and error inside the card<br>The trainer and staff designs differ slightly; the **trainer variant** is used for both. | 03 (TR-Notif-*), 08 (ADM-Inbox-*) |
| S11 | `shared/components/SequenceFormation.tsx` + `.module.css` | Numbered member rows with avatar, an order glyph, and mandatory/optional as the existing `RadioGroup` laid out inline; «تقديم في الترتيب» tertiary, remove as tertiary; error summary at the top, template select + note, card footer with the primary action. | 04 (committee, agreement signers) |
| S12 | Feature components used by more than one module | Each restyled once, here:<br>• `agreements/components/AgreementDocumentView` (04, 03): file tile, 3 data tiles, mono hash, signing note<br>• `agreements/components/SigningSequenceTimeline` (04, 06): ruled signer rows with initials, chips for mandatory / e-signature / status + date<br>• `screening/components/ScreeningAttachments` (04, 06): file rows with a type tile and «معاينة»<br>• `screening/components/ApplicationSectionsReview` (04, 06): compact section rows<br>• `submissions/components/SubmissionRounds` (03, 06): rounds as a timeline (label, file · date · status, preview link, note quote), log always visible<br>• `engagements/components/PlanDetailsList` / `DetailRows` (03, 05): icon facts grid with a `columns` prop (2–4)<br>• `withdrawal/components/TerminationPanel` + `TerminationSummary` + `withdrawal.content.ts` (03, 05): restyle the reason radios, note and warning in place; add the new «أُنهي ارتباطك…» key<br>• `applications/components/ApplicationErrorSummary` (02, 05, 06): alert-box look with linked errors<br>• `applications/components/DynamicFieldRenderer` + `MultiSelectDropdown` (02, 03, profile): «مطلوب لخدمة» as an info Tag; checkbox grid restyle (chips wait for G5) | 02, 03, 04, 05, 06 |
| S13 | `features/entitlements/EntitlementsPage.module.css` (03 + 06) | Add every new class both modules need, so neither module edits the file. | 03, 06 |

**Content files shared across modules** stay in their module's file list, under one rule:
*add keys only; never rename or reword a key another page reads.* This covers
`myApplications`, `profile`, `submissions`, `entitlements`, `engagements`, `screening`
and `agreements` content.

## Phase 2 — what was built (use these APIs)

All on `redesign/expert-hub-shared`. Paths are under `frontend/src/`.

| # | Component | API module agents use |
|---|---|---|
| S1 | `shared/workspace/PageHead` | `tone="brand"`, `eyebrow`, `stats: {id, icon, label, value, attention?}[]`, `statsLayout: 'status' | 'kpi'` (status sits beside the title, kpi is a row of figures under it), `strip` (free content under the title row). Breadcrumbs render above the hero. No pattern layer: the design hides it (`.v2-hero .v2-pattern{display:none}`). |
| S1 | `shared/workspace/IconTile` | Tones `primary`, `warning`, `error`, `info`, `success`, `onBrand`. |
| S2 | `shared/workspace/RecordHead` | `tone="brand"`, `eyebrow`, `end` (SLA chip side), `facts: {id, label, value, icon?}[]` (labelled meta grid), `cells: {id, icon, value}[]` (icon facts), `rule` (one-line rule band). `tags` sit beside the name. |
| S3 | `shared/workspace/Panel` | Restyle only: larger header, toolbar and footer are ground-tinted bands. No new props. |
| S4 | `shared/components/SystemMessage` | `tone: success|info|warning|error` (default `error` when `code` is set), `showCode` (403/404 numeral, off by default), `actions` (extra buttons). Rendered as a centred result card. |
| S4 | `shared/components/PageLoadError` | `breadcrumbs`, `kind: 'error' | 'notFound'`, `inPage` (card only, title becomes `h2`, for use under the page's own hero/tabs). Retry is now the primary button. |
| S5 | Header menus | Icons per destination, user band, logout in its own group. Done; modules do nothing. |
| S6 | Footer | **Not changed.** The design footer is the generic Academy footer with `#` placeholder links; ours carries real URLs. Owner question. |
| S7 | `shared/components/ActiveFilterChips` | `layout="band"`, `clearLabel` + `onClearAll` (end-aligned «مسح التصفية»). |
| S8 | `shared/workspace/SectionTabs` | `label`, `tabs: {id, href, label, count?}[]`, `current`. Module 06 and 08 replace their area navs with it. |
| S9 | `shared/workspace/NoteList` | `notes: {id, icon, text, warn?}[]`, `columns?: 1|2|3`, `label?`. |
| S10 | `features/notifications/MyNotificationsPage` | Done for both routes (trainer variant). Modules 03 and 08 do not edit it. |
| S11 | `shared/components/SequenceFormation` | Done. Module 04 does not edit it. |
| S12 | Cross-module feature components | Done: AgreementDocumentView, SigningSequenceTimeline, ScreeningAttachments, ApplicationSectionsReview, SubmissionRounds, PlanDetailsList/DetailRows (new `icon` per row and `columns` 1–4; DetailRows unchanged unless opted in), TerminationPanel/TerminationSummary + `withdrawal.content` (`withdrawnByTrainerDetail`), ApplicationErrorSummary, DynamicFieldRenderer, MultiSelectDropdown. **No module edits these files.** |
| S13 | `features/entitlements/EntitlementsPage.module.css` | Added classes — module 03: `page`, `infoBox`, `infoBoxIcon`, `footNote`; module 06: `toolbarCount`, `who`, `amount`, `notSet`, `chain`, `chainStep` (`data-state="ok|missing"`), `chainSeparator`. **No module edits this file.** |

Icon names: the FADS icon set has no checkmark or user glyph; success uses `task-done-01`. List the set with
`grep -ohE "^s+'[a-z0-9-]+'" frontend/src/design-system/primitives/Icon/registry/*.ts`.

## Design-system gaps

These are **not** built in Phase 2 or 3. Each is a separate design-system task: verify
against the Figma node, then build one component per session. Until then, modules use
the interim mapping below.

| # | Gap | Interim mapping | Raised by |
|---|---|---|---|
| G1 | Semantic **brand-surface** tokens (hero `#14573a`; on-brand text `#e5f6ec` / `#d7f0e1` / `#a6d9bb`) | `--fads-ref-primary-800` / `-100` / `-200` (ref tokens are already used in feature CSS) | 01, 02, 03, 04, 08 |
| G2 | Translucent white on brand (8 / 12 / 16 %) | `--fads-sys-divider-color-alpha-white`, `--fads-sys-tag-oncolor-bg` | 03, 05, 06 |
| G3 | Button variants: on-brand outline, `danger`, `danger-outline`, `danger-ghost` | `onColor` primary; `secondary` / `tertiary` | 01, 02, 04, 05, 08 |
| G4 | Pill / segmented tabs with counts | Existing `Tabs` look in-page; S8 for route navs | 01, 03, 06, 08 |
| G5 | Toggle chip / chip-style checkbox | DS `Checkbox` in a wrapping grid | 02, 08 |
| G6 | Progress / meter bar (scores, SLA, routed count) | Numbers only, or the existing local token-based bars | 04, 05, 08 |
| G7 | Radio-card tile (service choice) | DS `Radio` | 03 |
| G8 | Halo icon for result cards / dialogs; Modal with a centred icon | `ItemIcon contained`; Modal `icon` slot | 01, 02, 03, 05, 06 |
| G9 | Large status-block Alert (48px icon tile) | DS `Alert` | 05, 08 |
| G10 | Compact `FileUploader` row | DS `FileUploader` | 05 |
| G11 | Segmented 1–5 rating input | DS `Select` (as today) | 04 |
| G12 | Danger `MenuListItem` (logout) | Plain item after a divider | 03, 04 |
| G13 | `Table` full-width sub-row; row `className` hook | Info in the cell | 05, 06 |
| G14 | Radius above 16px, and 10/12/14px | `--fads-sys-radius-md` / `-lg` | 01, 02 |
| G15 | Semantic feedback **surface** tokens (success/warning/error/info background + border, outside Tag and Alert); KPI "hot" tile | Tag and Alert component tokens where they fit; otherwise left out | 02, 04, 05 |
| G16 | Speaker purple (`#5925dc` family) | `information` Tag | 06 |
| G17 | Shadows: card hover elevation, sticky-bar elevation, halo ring | `--fads-sys-card-shadow` / `-menu-shadow`, or none | 01, 05 |
| G18 | Check against Figma before any change: `Steps`, `ContentSwitcher size="lg"`, `Breadcrumbs` (slash), `EmptyState` / `ErrorState`, `Modal`, `Alert`, `Table` | No change; if Figma differs from the design pack, Figma wins | 01, 02, 05 |
| G19 | Gradients (account menu, IBAN block) | Flat `--fads-ref-primary-800` | 03, 04, 06 |

## Owner decisions

Each row is built as its safe visual part unless you rule otherwise. The full rows,
with what is planned, are in each module's table below.

**A. The design reverses a recorded ruling**

| Module | Design wants | Ruling it reverses |
|---|---|---|
| 06 | Tabbed staff trainer profile | J-15 AC-1 (deliberately one screen) |
| 08 | `F-`, `EV-` and `CAP-` codes on the permission matrix, notification matrix and SLA console | P-205 (remove BRD codes from screens) |
| 01 | Classification as a coloured badge | P-335 ("remove the tag") |
| 04 | Action card in a side column, evidence first | The action-first ruling in `ScreeningDetailPage` |
| 03 | Entitlement status colours | Q27 (all neutral) |
| 03 | Contracts and records moved to the Programs tab | P-266 placement |
| 03 | Sync status inside the action card | §0.9 (`SyncBanner` kept separate) |
| 01 | No SSO button while redirecting | P-178 (fallback button) |
| 05 | Selection bar with avatars only | BUG-039 (named, removable) |
| 05 | Pre-P-388 copy on excluded matches | P-388 |
| 06 | No programme line in the content queue | BUG-049 |
| 08 | Draft templates selectable | BR-0701 (approved only) |
| 08 | DS DatePicker in the log filters | RUN-023 (native date input) |
| 08 | No «تعديل» on undefined SLA rows | BR-0705 |
| 06 | Days remaining on every agreement row | F1 milestone rule |
| 06 | No ERP source note on entitlements | BR-0601 note |

**B. Needs new data from the API (not UI-only)**

| Module | What | Data that is missing |
|---|---|---|
| 03 | Home «بانتظارك» to-do list | `PortalHomeDto` has no offers, agreement, material or draft items |
| 04 | Staff stage stepper «مراحل الطلب» | Staff DTOs carry no timeline |
| 04 | Inbox status tabs with counts | `InboxListDto` has no per-status counts |
| 08 | Event names in the notification log | `NotificationLogDto` has `eventCode` only |
| 05 | «تنزيل» for submitted attachments | `SubmittedAttachmentDto` has no URL |
| 06 | Pending-bio count on the section tabs | Loaded only on `BioReviewPage` |

**C. Interaction changes**

| Module | Change |
|---|---|
| 04 | Post-interview decision for the whole request, with separate refer and reject dialogs |
| 03 | Tabs on my engagements (past as a table) and on engagement detail |
| 03, 06 | Dialogs replacing inline UI: withdrawal (03), bio-return reason (06), identity card (06; its «export unavailable» copy is obsolete since P-387) |
| 08 | Users and roles as master–detail, with a radio role picker |
| 02 | Form restructure:<br>• 7 steps instead of the schema's 9<br>• uploads inside their sections<br>• field sub-groups<br>• collapsed saved entries<br>• chips for multi-selects<br>• condensed review entries |
| 05 | Assignments:<br>• drag-to-rank<br>• «إعادة المطابقة» on a full rejection<br>• read-only named experts and implied category<br>• addendum confirm enabled with no file<br>• form footer before a type is chosen |
| 01, 02, 04, 08 | DS `DatePicker` instead of native date inputs (date of birth, interview, agreement, log) |
| 04 | 1–5 rating buttons; agreement setup stepper (safe only if derived from the server `stage`); dashboard recomposition (fixed queue, delta on every tile, quick links) |
| 01 | Directory: whole card as one link, 4 columns × 8 per page, simple pager |
| 03 | Accordions on the profile overview; collapsed submissions log; compact confirmed-engagement cards; no «إضافة خدمة» on application detail; no quick links on the empty home; a draft detail page (reachable only if the list link changes) |

**D. Copy that changes a stated policy**

| Module | Copy |
|---|---|
| 02 | Guest banner and J-Review-Guest promise «تعود… ببياناتك كما هي». This is false today: a guest can't save a draft, and login drops the form state. |
| 02 | J-Identity-NoMatch: "sign in or create an account to submit". The current copy says the account is created at submit, but the submit endpoint requires sign-in. |
| 02 | J-Nom-Form breadcrumb root «طلبات الانضمام» instead of «صندوق الطلبات» |
| 01 | Activation Invalid/Expired/Error offer «الصفحة الرئيسية» instead of login; profile error without «العودة إلى الدليل» |

**Corrections found while planning**

- The comment in `TrainerDirectoryPage.tsx:27-29` that "the API refuses `specialty`" is
  out of date. The public directory filters on it (`DirectoryEndpoints.cs:182-191`); the
  400 comes from the internal trainer search. Module 01 fixes the comment, and
  screen-map's `TR-Directory-Filters ?` is a pure restyle.
- The J-Review-Guest state can be driven by an existing condition
  (`nominee == null && !isAuthenticated`). Today a guest's submit fails with 401 and is
  shown as `submitFailed`.
- The AS-New-Errors summary can be driven by the existing `issues` state, but only once
  a request type is chosen.

---

# Module plans

Each module section keeps its planner's screen table, owner-decision rows and file
list. The planner's shared-change rows are merged into [Shared changes](#shared-changes)
above and are not repeated.

## 01 Public

Colour map used below (design `--pc-*` / raw hex → existing token): `#14573a` → `--fads-ref-primary-800` (also `--fads-sys-button-primary-bg-selected`); `#b8eacb` → `--fads-ref-primary-200`; `--pc-primary` `#1b8354` → `--fads-ref-primary-600`; `--pc-primary-50/100` → `--fads-ref-primary-50/100`; `--pc-body` → `--fads-sys-color-background-subtle`; `--pc-display` → `--fads-sys-card-text`/neutral-800; `--pc-para` → `--fads-ref-neutral-700`; `--pc-meta` → `--fads-ref-neutral-500`; `--pc-b1/b2/b3` → `--fads-ref-neutral-300/200/100`; white on brand → `--fads-sys-color-on-color-text`. Radii 20/24px → `--fads-sys-radius-lg` (16px; see gaps). No token for `#e5f6ec` / `#d7f0e1` (muted text on brand) or the `#0b2e1f66` hero shadow — gaps.

**Specialty filter (screen-map open point) — verified, filter is live.** `GET v1/directory` accepts `specialty` and filters on it (`backend/src/ExpertHub.Api/Profiles/DirectoryEndpoints.cs:182-191`, RUN-031; test `Cap04Tests.cs:669-670` `specialty=dom-001`). The 400 `specialty-filter-unavailable` is the **internal** trainer-search endpoint (`DirectoryEndpoints.cs:302-305`, `Cap04Tests.cs:776`), not the public directory. `DirectoryFilterBar` + `directoryService` already send it. The page-header comment in `TrainerDirectoryPage.tsx:27-29` («the API now refuses `specialty` with 400») is stale and should be corrected in the same edit (comment only). TR-Directory-Filters is therefore a pure restyle.

### Screens
| Design file | Change | Files to change |
|---|---|---|
| PUB-Landing-v2 | Hero → rounded brand-800 panel, 2 cols: eyebrow (with bar) + h1 + subtitle; white card with image/placeholder + h2 `invitation.heading` (exists in content, unrendered) + body + CTA. Eligibility: horizontal segmented switch (not vertical Tabs), panel card with tick list, side CTA card with icon. Steps → 4-col numbered cards. Final CTA → brand panel, on-colour buttons. | frontend/src/features/landing/LandingPage.tsx; frontend/src/features/landing/LandingPage.module.css; frontend/src/features/landing/LandingPage.test.tsx |
| PUB-Landing-Why-v2 | About switcher styled as pill segmented bar left-aligned (start), panel = card with heading + 2-col tick list (no banner image, no benefit cards) + CTA. | frontend/src/features/landing/LandingPage.tsx; frontend/src/features/landing/LandingPage.module.css |
| PUB-Landing-Goals-v2 | Goals panel = card heading + 2-col tick list (replaces icon grid). | frontend/src/features/landing/LandingPage.tsx; frontend/src/features/landing/LandingPage.module.css |
| PUB-Landing-Fields-v2 | Eligibility tab `fields`: same panel as main (heading, intro, tick list instead of 01/02 numbers). Copy matches; `TODO(content)` stays. | frontend/src/features/landing/LandingPage.tsx; frontend/src/features/landing/LandingPage.module.css |
| PUB-Landing-Terms-v2 | Eligibility tab `conditions`: as Fields. Copy matches. | frontend/src/features/landing/LandingPage.tsx; frontend/src/features/landing/LandingPage.module.css |
| PUB-Landing-SignedIn-v2 | none in the page (landing is session-agnostic); only the header differs — shared. | — |
| TR-Directory-v2 | Hero → brand-800 panel: text start, 3 stat tiles (icon + number + label) end. Filters + grid + count/pager inside one bordered card: tools strip (subtle bg, bottom border), grid, footer with count + pager. Card: avatar + classification top row, name, chips, footer «البرامج: N» + «عرض الملف التعريفي» with arrow. | frontend/src/features/directory/TrainerDirectoryPage.tsx; frontend/src/features/directory/TrainerDirectoryPage.module.css; frontend/src/features/directory/components/TrainerCard.tsx; frontend/src/features/directory/components/TrainerCard.module.css; frontend/src/features/directory/components/DirectoryFilterBar.module.css; frontend/src/features/directory/directory.content.ts |
| TR-Directory-Filters-v2 | Tools strip: search grows, specialty Select fixed width, tertiary «مسح التصفية» inline, bottom-aligned. Behaviour already exists (see note). Fix stale header comment. | frontend/src/features/directory/components/DirectoryFilterBar.tsx; frontend/src/features/directory/components/DirectoryFilterBar.module.css; frontend/src/features/directory/TrainerDirectoryPage.tsx |
| PUB-Directory-Empty-v2 | EmptyState rendered inside the directory card body (neutral icon tile), secondary clear button. Copy matches; already wired to `hasActiveDirectoryFilters`. | frontend/src/features/directory/TrainerDirectoryPage.tsx; frontend/src/features/directory/TrainerDirectoryPage.module.css |
| PUB-Directory-Error-v2 | ErrorState inside the card body, primary retry; hero + tools still shown (already). Styling only. | frontend/src/features/directory/TrainerDirectoryPage.tsx; frontend/src/features/directory/TrainerDirectoryPage.module.css |
| TR-Directory-Profile-v2 | Breadcrumbs above a rounded brand hero (not full-bleed band): xl avatar, classification, h1, a «البرامج» stat box = `deliveredPrograms.length`. Body split: main col = bio card + programs card (heading with count chip); side card = specialties (large chips) + block secondary «العودة إلى الدليل». Specialties leave the hero. | frontend/src/features/directory/PublicTrainerProfilePage.tsx; frontend/src/features/directory/PublicTrainerProfilePage.module.css; frontend/src/features/directory/directory.content.ts |
| PUB-Profile-NoPrograms-v2 | Programs card: count chip «0» (zero style) + subtle inline empty note row (icon + text) instead of bare paragraph. Existing `deliveredPrograms.length === 0` branch. | frontend/src/features/directory/PublicTrainerProfilePage.tsx; frontend/src/features/directory/PublicTrainerProfilePage.module.css |
| PUB-Profile-Hidden-v2 | Breadcrumb kept («دليل الخبراء والمدربين / —»), centred result card, neutral search icon, single **primary** «العودة إلى الدليل» (today secondary). Via shared PageLoadError restyle. | frontend/src/features/directory/PublicTrainerProfilePage.tsx |
| PUB-Profile-Error-v2 | Same card, error icon, primary retry only — the back-to-directory button is not shown on error (today shown on both). | frontend/src/features/directory/PublicTrainerProfilePage.tsx |
| PUB-Login-v2 | Split card: side panel (tinted, brand icon tile, h1 + body) and main panel (block primary lg SSO button, dev note as small icon line, tertiary back link). Today a single prose column of Alerts. | frontend/src/features/auth/LoginPage.tsx; frontend/src/features/auth/AuthPages.module.css |
| PUB-Login-Expired-v2 | Warning Alert moves into the main panel above the button. | frontend/src/features/auth/LoginPage.tsx; frontend/src/features/auth/AuthPages.module.css |
| PUB-Login-Redirecting-v2 | Status row with spinner (DS `Loading`) + `redirectingNotice` in main panel; design omits the button (see owner decision). | frontend/src/features/auth/LoginPage.tsx; frontend/src/features/auth/AuthPages.module.css |
| PUB-Callback-v2 | Pending: centred result card, large spinner in halo, text as `<h1>` (today a `<p>` with the title id). | frontend/src/features/auth/AuthCallbackPage.tsx; frontend/src/features/auth/AuthPages.module.css |
| PUB-Callback-Failed-v2 | Result card, error halo, primary «إعادة المحاولة» → login. Via shared SystemMessage restyle; page passes error tone. | frontend/src/features/auth/AuthCallbackPage.tsx |
| PUB-Unauthorized-v2 | Result card, warning halo, no big «403» numeral, primary home button. Page passes warning tone instead of `code`. | frontend/src/features/auth/UnauthorizedPage.tsx |
| PUB-NotFound-v2 | Result card, info halo, no «404» numeral. Page passes info tone. | frontend/src/features/system/ExpertHubNotFoundPage.tsx |
| PUB-Activate-v2 | Split card: side (brand icon tile, h1, intro, dl ref + status Tag, access note) / main (panel heading «التحقق عبر يقين» + description, 2-col form, action row end-aligned). Today one stacked card with info Alert. | frontend/src/features/identity/ActivationPage.tsx; frontend/src/features/identity/ActivationPage.module.css |
| PUB-Activate-Verifying-v2 | Busy button shows inline spinner + `verifying` label (label exists). | frontend/src/features/identity/ActivationPage.tsx; frontend/src/features/identity/ActivationPage.module.css |
| PUB-Activate-Failed-v2 | Error Alert (titled) sits in main panel above the form. Existing `yaqeenFailed`. | frontend/src/features/identity/ActivationPage.tsx; frontend/src/features/identity/ActivationPage.module.css |
| PUB-Activate-Email-v2 | Same split card; main panel heading + description + primary «تفعيل الحساب». | frontend/src/features/identity/ActivationPage.tsx; frontend/src/features/identity/ActivationPage.module.css |
| PUB-Activate-Existing-v2 | Same split card; main panel «لديك حساب لدى الأكاديمية» + «تسجيل الدخول». | frontend/src/features/identity/ActivationPage.tsx; frontend/src/features/identity/ActivationPage.module.css |
| PUB-Activate-Success-v2 | Centred result card, success halo, h1 + body (today a success Alert inside a start-aligned card), primary «عرض طلبي» + secondary «الذهاب إلى البوابة». | frontend/src/features/identity/ActivationPage.tsx; frontend/src/features/identity/ActivationPage.module.css |
| PUB-Activate-Invalid-v2 | Result card, error halo; action = primary «الصفحة الرئيسية» (today «تسجيل الدخول»). New string `homeLabel` (ar+en). | frontend/src/features/identity/ActivationPage.tsx; frontend/src/features/identity/activation.content.ts |
| PUB-Activate-Expired-v2 | Result card, warning halo; action «الصفحة الرئيسية». | frontend/src/features/identity/ActivationPage.tsx; frontend/src/features/identity/activation.content.ts |
| PUB-Activate-Used-v2 | Result card, info halo; action «تسجيل الدخول» (as today). | frontend/src/features/identity/ActivationPage.tsx |
| PUB-Activate-Unavailable-v2 | Result card, error halo; action «تسجيل الدخول» (as today). | frontend/src/features/identity/ActivationPage.tsx |
| PUB-Activate-Error-v2 | Result card, error halo; primary retry + secondary «الصفحة الرئيسية» (today retry + login). | frontend/src/features/identity/ActivationPage.tsx; frontend/src/features/identity/activation.content.ts |

Copy: every Arabic string in the 32 screens already exists in `landing.content.ts`, `directory.content.ts`, `activation.content.ts` or `shell.content.ts`. The only new strings are the activation `homeLabel` (ar/en) and, if wanted, a directory `programsCount` formatter («البرامج: N») — or compose from existing `card.programsLabel`.

### Needs owner decision
| Screen(s) | Design wants | Today | Safe visual part planned |
|---|---|---|---|
| TR-Directory*, TR-Directory-Profile, PUB-Profile-NoPrograms | Classification as a coloured badge/pill (green «خبير معتمد», blue «مدرب أول/معتمد»), with icon | `P-335` item 9 (owner: "remove the tag") — classification is plain text, never a `Tag`; asserted in `PublicTrainerProfilePage.test.tsx:56` | Move the classification text to the card's top row / hero beside the name, as text (muted / primary-200 on brand). No badge, no per-class colour. |
| TR-Directory-v2 | Whole card is one link (`<a class="v2-pcard">`) | Name link + «عرض الملف التعريفي» link, accessible name per trainer (05 EH-PUB-02 §18, WCAG 2.4.4) | Keep both links; style the footer link with arrow icon; hover on card via CSS only. |
| TR-Directory-v2 | 4-column grid, 8 per page, simple «السابق / التالي» pager with count in a card footer | `PAGE_SIZE = 9`, 3-col, DS numbered `Pagination` | Keep 9 and DS `Pagination`; move count + Pagination into the card footer; grid 3 cols desktop, 2 tablet, 1 phone. |
| PUB-Login-Redirecting-v2 | No SSO button while redirecting (spinner status only) | Button always visible as the fallback for a blocked/failed handshake (`P-178`) | Status row with spinner; keep the button below it. |
| PUB-Login-v2 (dev note) | Dev note shown in every state including Redirecting | Dev note only when `isPlaceholderAuth`; redirect notice only otherwise | Keep current condition; restyle the dev note as a small icon line. |
| PUB-Activate-v2 / Verifying / Failed | Date of birth as DS `DatePicker` (button, formatted Arabic date) | `TextInput type="date"` holding an ISO string that `validateYaqeenInput` checks | Keep `TextInput`; place both fields in a 2-col form row. Swap only if owner agrees (needs Date↔ISO adapter at the field). |
| PUB-Activate-Invalid/Expired/Error | Action «الصفحة الرئيسية» instead of «تسجيل الدخول» (Used/Unavailable keep login) | Every problem/error phase offers login | Low risk (links only) — planned in Screens; confirm before shipping. |
| PUB-Profile-Error-v2 | No «العودة إلى الدليل» on the retryable error | Back button on both not-found and error | Planned as design; confirm. |

### Module file list (the only files this module may edit)
frontend/src/features/landing/LandingPage.tsx
frontend/src/features/landing/LandingPage.module.css
frontend/src/features/landing/LandingPage.test.tsx
frontend/src/features/directory/TrainerDirectoryPage.tsx
frontend/src/features/directory/TrainerDirectoryPage.module.css
frontend/src/features/directory/TrainerDirectoryPage.test.tsx
frontend/src/features/directory/components/TrainerCard.tsx
frontend/src/features/directory/components/TrainerCard.module.css
frontend/src/features/directory/components/DirectoryFilterBar.tsx
frontend/src/features/directory/components/DirectoryFilterBar.module.css
frontend/src/features/directory/directory.content.ts
frontend/src/features/directory/PublicTrainerProfilePage.tsx
frontend/src/features/directory/PublicTrainerProfilePage.module.css
frontend/src/features/directory/PublicTrainerProfilePage.test.tsx
frontend/src/features/auth/LoginPage.tsx
frontend/src/features/auth/LoginPage.test.tsx
frontend/src/features/auth/AuthCallbackPage.tsx
frontend/src/features/auth/UnauthorizedPage.tsx
frontend/src/features/auth/AuthPages.module.css
frontend/src/features/system/ExpertHubNotFoundPage.tsx
frontend/src/features/identity/ActivationPage.tsx
frontend/src/features/identity/ActivationPage.module.css
frontend/src/features/identity/ActivationPage.test.tsx
frontend/src/features/identity/activation.content.ts

## 02 Join request

Context for the implementer (read first):
- Every screen renders through `NewApplicationPage.tsx`. Keep its P-392 behaviour (commit 810be1f, 2026-11-04): identity fields with `ownership === 'sso-profile'` and a prefill value are set `readOnly: true`, and the verified value overrides draft values (`{ ...filled, ...draft.values, ...verified }`). Restyle around that. Do not touch the loading, merging, validation, step derivation, save or submit code.
- Design copy was rendered from our app, so most Arabic already matches `newApplication.content.ts` and `identity.content.ts`. The copy changes below are the only ones.
- Steps today are derived from the schema: services, then one step per schema section (basic info, qualifications, professional certs, work experience, training, readiness), then attachments, then review. That is 9 steps. The design has 7 (see Needs owner decision). The restyle keeps the derived list.
- Colour map (`.v2 --pc-*` to tokens): primary `#1b8354` = `--fads-ref-primary-600`; `-700` = `primary-700`; `-50`/`-100` = `primary-50`/`primary-100`; hero `#14573a` = `primary-800`; `#f7fdf9` = `primary-25`; body `#f9fafb` = `neutral-50` / `--fads-sys-color-background-subtle`; text `#1f2a37`/`#384250`/`#6c737f` = `neutral-800/700/500`; borders `#d2d6db`/`#e5e7eb`/`#f3f4f6` = `neutral-300/200/100` (`--fads-sys-color-border-default` = neutral-200). Success, warning, error and info tints exist only as component tokens (`--fads-sys-tag-*`, alert), not as `--fads-sys-*` semantic surfaces. See the gap below.
- Radii in the design are 10, 12 and 14px. Only 4, 8 and 16 exist, so use `--fads-sys-radius-md` or `--fads-sys-radius-lg` (gap recorded).

### Screens
| Design file | Change | Files to change |
|---|---|---|
| J-Identity-v2 | Gate becomes a two-pane card. Side pane: «قبل البدء» eyebrow, H2 «تأكيد الهوية» with description, ID-type radios as selectable cards, verification note. Main pane: Yaqeen form panel (heading, description, fields, submit at the end). Page header becomes the brand hero. | frontend/src/features/identity/IdentityGate.tsx; frontend/src/features/identity/IdentityGate.module.css; frontend/src/features/identity/identity.content.ts; frontend/src/features/applications/NewApplicationPage.tsx; frontend/src/features/applications/NewApplicationPage.module.css |
| J-Identity-Manual-v2 | Same two-pane layout. Manual panel: the description sits under the heading as text, not an info Alert. The `deferredNote` info box appears above «المتابعة». | frontend/src/features/identity/IdentityGate.tsx; frontend/src/features/identity/IdentityGate.module.css |
| J-Identity-Failed-v2 | Same layout. The `yaqeenFailed` error Alert (title + body) moves inside the main panel, above the fields. Copy already matches. | frontend/src/features/identity/IdentityGate.tsx; frontend/src/features/identity/IdentityGate.module.css |
| J-Identity-NoMatch-v2 | Outcome view: side pane keeps heading. Main pane gets a "verified" strip («تم التحقق من هويتك», `identity.fullName`, success Tag «يقين», shown only when `identity.verified`) and an info outcome block (icon, title, body, primary button). Body copy changes (see Needs owner decision). | frontend/src/features/identity/IdentityGate.tsx; frontend/src/features/identity/IdentityGate.module.css; frontend/src/features/identity/identity.content.ts |
| J-Identity-Matched-v2 | Same outcome layout with a success-tone block. Copy matches. | frontend/src/features/identity/IdentityGate.tsx; frontend/src/features/identity/IdentityGate.module.css |
| J-Identity-Blocked-Trainer-v2 | Same outcome layout with a warning-tone block. Copy matches. Href unchanged (`expertHubPaths.profile`). | frontend/src/features/identity/IdentityGate.tsx; frontend/src/features/identity/IdentityGate.module.css |
| J-Identity-Blocked-Open-v2 | Same as Blocked-Trainer. Copy matches. | frontend/src/features/identity/IdentityGate.tsx; frontend/src/features/identity/IdentityGate.module.css |
| J-Identity-Unavailable-v2 | Outcome layout, error tone, no verified strip. Copy matches; sign-in button stays. | frontend/src/features/identity/IdentityGate.tsx; frontend/src/features/identity/IdentityGate.module.css |
| J-Services-v2 | Brand hero (H1 + intro). Steps sit in a Card. The step panel becomes a Card: header (H2, step description, pill «الخطوة N من M» from `stepIndex`/`stepDefs.length`), body, and footer holding the actions bar. Services become icon tiles (4-col grid) with a check box. The speaker note becomes an info Alert. Next reads «التالي: <next step title>». | frontend/src/features/applications/NewApplicationPage.tsx; frontend/src/features/applications/NewApplicationPage.module.css; frontend/src/features/applications/components/ServiceSelection.tsx; frontend/src/features/applications/components/ServiceSelection.module.css; frontend/src/features/applications/newApplication.content.ts |
| J-Services-Guest-v2 | Guest banner becomes a banner row (icon, title, body, «تسجيل الدخول» primary button to `expertHubPaths.login`) above the steps. The `draftBlocked` warning Alert moves inside the step card body and uses Alert `action`. Banner body copy changes (owner decision). | frontend/src/features/applications/NewApplicationPage.tsx; frontend/src/features/applications/NewApplicationPage.module.css; frontend/src/features/identity/identity.content.ts |
| J-Services-Error-v2 | Error summary moves inside the step card body. The services fieldset gets an invalid (error-border) state when `servicesError` is set; the inline error sits under the grid. | frontend/src/features/applications/NewApplicationPage.tsx; frontend/src/features/applications/components/ServiceSelection.tsx; frontend/src/features/applications/components/ServiceSelection.module.css; frontend/src/features/applications/components/ApplicationErrorSummary.tsx; frontend/src/features/applications/components/ApplicationErrorSummary.module.css |
| J-Draft-Resumed-v2 | The `resumed` notice becomes a success banner row (check icon) above the steps instead of an info Alert in the header. | frontend/src/features/applications/NewApplicationPage.tsx; frontend/src/features/applications/NewApplicationPage.module.css |
| J-Draft-Failed-v2 | Save note in the card footer turns error-coloured with an icon when `saveFailed`. Copy matches. | frontend/src/features/applications/NewApplicationPage.tsx; frontend/src/features/applications/NewApplicationPage.module.css |
| J-Personal-v2 | The section's fields sit in a bordered "field group" card (header with ItemIcon and section title, plus an optional status Tag computed from `fieldErrors` for that section). Responsive multi-column grid (up to 4 cols). Footer buttons: save draft = secondary, back = tertiary. Sub-groups inside the section are an owner decision. | frontend/src/features/applications/components/ApplicationFormSection.tsx; frontend/src/features/applications/components/ApplicationFormSection.module.css; frontend/src/features/applications/NewApplicationPage.tsx; frontend/src/features/applications/NewApplicationPage.module.css |
| J-Personal-Prefill-v2 | The prefill Alert moves to the top of the step body, info tone with title. Body copy shortens to «راجعها وعدّل ما تغيّر منها. لن يُرسل شيء حتى تكمل الطلب وترسله بنفسك.» (keep the P-392 read-only sentence; owner decision). | frontend/src/features/applications/NewApplicationPage.tsx; frontend/src/features/applications/newApplication.content.ts |
| J-Personal-Verified-v2 | Read-only (P-392) fields keep rendering read-only. Visually they should group into a success-tinted "verified data" block (see Needs owner decision). The guest banner shows as on Services-Guest. | frontend/src/features/applications/components/ApplicationFormSection.tsx; frontend/src/features/applications/components/ApplicationFormSection.module.css |
| J-Personal-Errors-v2 | Error summary inside the card body, error tone, links list. The Steps item gets `error: true` when any `fieldErrors` key belongs to that step's section (DS `Steps` supports `error`). The group header shows an error Tag. | frontend/src/features/applications/NewApplicationPage.tsx; frontend/src/features/applications/components/ApplicationErrorSummary.tsx; frontend/src/features/applications/components/ApplicationErrorSummary.module.css; frontend/src/features/applications/components/ApplicationFormSection.tsx |
| J-Unsaved-v2 | Modal gets a warning `icon` (Modal has an `icon` prop). Leave = danger-outline in the design (gap), keep secondary. Stay = primary. Copy matches. | frontend/src/features/applications/NewApplicationPage.tsx |
| J-Education-v2 | Repeatable entries restyle: entry card with ItemIcon, bold title, remove as a small tertiary button. Add becomes a full-width dashed «+ إضافة …» row (Button inside a dashed wrapper). Empty state is a muted row inside the group. Attachment rule block: tinted panel with icon, label, required Tag (warning tone «مطلوب»), and hint. | frontend/src/features/applications/components/RepeatableSection.tsx; frontend/src/features/applications/components/RepeatableSection.module.css |
| J-Certs-Filled-v2 | Same as Education. Per-entry certificate upload (P-394) stays. File row and progress come from the DS FileUploader as is. | frontend/src/features/applications/components/RepeatableSection.tsx; frontend/src/features/applications/components/RepeatableSection.module.css |
| J-Experience-v2 | Same entry and group styling. CV upload placement is an owner decision. | frontend/src/features/applications/components/RepeatableSection.tsx; frontend/src/features/applications/components/RepeatableSection.module.css |
| J-Training-v2 | Field-group card. «مطلوب لخدمة: …» becomes an info Tag beside the label (today it is text). Multi-selects render as chips (DS gap; owner decision). | frontend/src/features/applications/components/ApplicationFormSection.tsx; frontend/src/features/applications/components/ApplicationFormSection.module.css |
| J-Upload-Errors-v2 | Each rule in a tinted panel (icon, label, Tag, hint), in a 2-col grid. A rule with an errored file gets an error border. Messages already exist in content; the FileUploader renders them. | frontend/src/features/applications/components/AttachmentSection.tsx; frontend/src/features/applications/components/AttachmentSection.module.css |
| J-Availability-v2 | Field-group card. Day and option chips are the same chip gap as Training. | frontend/src/features/applications/components/ApplicationFormSection.tsx; frontend/src/features/applications/components/ApplicationFormSection.module.css |
| J-Review-v2 | 2-col grid of section cards (services and basic info full width). Each card header: ItemIcon, H3, tertiary sm «تعديل» (existing `onEditStep`). Services render as chips. Flat sections use a 2–3 col `dl` with dashed row dividers. Files list in its own card. | frontend/src/features/applications/components/ApplicationReview.tsx; frontend/src/features/applications/components/ApplicationReview.module.css |
| J-Review-Missing-v2 | The missing-items Alert changes tone from warning to error and its list becomes links. Sections with missing items get an error border and mark, derived from `completeness.fieldErrors` (field → section via schema) and `missingAttachmentRuleIds`. | frontend/src/features/applications/components/ApplicationReview.tsx; frontend/src/features/applications/components/ApplicationReview.module.css |
| J-Review-Guest-v2 | NEW STATE. Warning Alert inside the review step: «سجّل الدخول لتقديم طلبك», a body, and an `action` button «تسجيل الدخول للتقديم» linking to `expertHubPaths.login`. **Driving condition exists:** `nominee == null && !isAuthenticated`. That is the guest who passed IdentityGate; their `POST /me/applications/submit` is `RequireAuthorization()` (ApplicationEndpoints.cs:201), so today it fails into `submitFailed`. Prefer `!isAuthenticated` over `!canSaveDraft`. Swapping the footer submit button is an owner decision. | frontend/src/features/applications/NewApplicationPage.tsx; frontend/src/features/identity/identity.content.ts |
| J-Confirm-v2 | Modal gets a primary-tone `icon` (halo). Copy matches. | frontend/src/features/applications/NewApplicationPage.tsx |
| J-Submit-Failed-v2 | The `submitFailed` Alert moves inside the step card body, above the review. Body copy changes to «حدث خطأ أثناء تقديم طلبك. لم يُفقد ما أدخلته — حاول مرة أخرى.» (verify current string; edit only if different). | frontend/src/features/applications/NewApplicationPage.tsx; frontend/src/features/applications/newApplication.content.ts |
| J-Submitted-v2 | Centred result card: success halo icon, H1, body, reference row (icon + label + bold `bdi` reference), buttons. Design order is «عرض تفاصيل الطلب» then «الذهاب إلى طلباتي». Keep both links, swap which one is primary. Uses the shared result panel if the lead provides one. | frontend/src/features/applications/NewApplicationPage.tsx; frontend/src/features/applications/NewApplicationPage.module.css |
| J-Blocked-v2 | Result card, warning halo. The body becomes plain text, not an info Alert. Primary «عرض الطلب الحالي». Design drops the secondary «الذهاب إلى طلباتي» (owner decision; keep it). | frontend/src/features/applications/NewApplicationPage.tsx; frontend/src/features/applications/NewApplicationPage.module.css |
| J-Blocked-Trainer-v2 | Result card, info halo, primary «إضافة خدمة». Secondary as for Blocked. | frontend/src/features/applications/NewApplicationPage.tsx; frontend/src/features/applications/NewApplicationPage.module.css |
| J-Schema-Unavailable-v2 | Result card, warning halo. Copy matches. The design button is «الذهاب إلى طلباتي» where today it is retry. Add it via PageLoadError's existing `action` prop and keep retry (owner decision). | frontend/src/features/applications/NewApplicationPage.tsx; frontend/src/features/applications/newApplication.content.ts |
| J-Load-Error-v2 | Result card, error halo. The title reads «تعذّر تحميل نموذج الطلب»: check `errors.loadFailedTitle` and adjust it, plus its EN copy, if it differs. Retry stays. The visual comes from the shared PageLoadError restyle. | frontend/src/features/applications/newApplication.content.ts |
| J-Nom-Form-v2 | Same form chrome. The on-behalf note becomes an info banner row (icon + text, name bold) instead of a tinted Alert. Breadcrumb root copy changes «صندوق الطلبات» → «طلبات الانضمام» (owner decision: the key is shared with NominationsPage). | frontend/src/features/applications/NewApplicationPage.tsx; frontend/src/features/applications/NewApplicationPage.module.css; frontend/src/features/applications/newApplication.content.ts |
| J-Nom-Success-v2 | Result card (success). Design buttons are «طلبات الانضمام» and «تسجيل متقدّم آخر». Today they are «عرض تفاصيل الطلب» (internal detail) and «تسجيل متقدّم آخر». Restyle only; link change is an owner decision. | frontend/src/features/applications/NewApplicationPage.tsx; frontend/src/features/applications/NewApplicationPage.module.css |
| J-Nom-Blocked-v2 | Result card, warning halo, body as text. Design shows only «تسجيل متقدّم آخر»; today it also shows «عرض الطلب الحالي» when open (keep it). | frontend/src/features/applications/NewApplicationPage.tsx; frontend/src/features/applications/NewApplicationPage.module.css |

### Needs owner decision
| Screen(s) | Design wants | Today | Safe visual part planned |
|---|---|---|---|
| All form screens | 7 steps: certs merged into the qualifications step; no separate attachments step | 9 schema-derived steps (one per schema section + attachments step) | Keep the derived step list; restyle only. The pill reads «الخطوة N من M» with the real count |
| J-Personal-v2, J-Experience-v2, J-Training-v2, J-Upload-Errors-v2 | Uploads inline in their sections (photo in Personal, CV in Experience, references in Training) | Application-level uploads live on the `attachments` step (`AttachmentSection`); only per-entry rules (P-394) are inline | Restyle AttachmentSection panels to the design's `v2-upl` look on the attachments step |
| J-Personal-* | Sub-groups inside a section, each with its own header (names, identity, sector, links, photo) | The schema has no field-group attribute; one section = one field list | One field-group card per section |
| J-Personal-Verified-v2 | Read-only identity shown as a summary card «بيانات موثّقة / موثّق من يقين … تُقرأ من «يقين» ولا تُعدَّل هنا», removed from the field grid | P-392: verified fields render read-only inline. The source is FAST for signed-in users, not always Yaqeen | Style read-only fields with a success tint; no "يقين" label until confirmed |
| J-Education, J-Certs-Filled, J-Experience | Saved entries collapse to one-line summaries with «تعديل»; one entry open for editing | Every entry renders expanded | Entry card and dashed add-row restyle only |
| J-Training, J-Availability, J-Experience | Multi-select options as chips; days as chip buttons | Checkbox fieldset, or MultiSelectDropdown for long lists | Needs the DS chip (gap). Until then restyle the checkbox grid |
| J-Review-Guest-v2 | The footer primary button becomes «تسجيل الدخول للتقديم» for guests. Body promises «وتعود بعده إلى هذه الخطوة ببياناتك كما هي» | A guest can press submit; the API returns 401, shown as `submitFailed`. A guest cannot save a draft, and the login link does not preserve form state, so the promise is false today | Add the Alert panel with a sign-in `action`, shown when `nominee == null && !isAuthenticated`. Drop the "return with your data" clause. Leave the submit button as is |
| J-Services-Guest, J-Personal-Verified, J-Review-Guest | Guest banner: «…لكن تقديمه وحفظ مسودته يتطلّبان تسجيل الدخول. سجّل الدخول في أي وقت، وتعود إلى الخطوة نفسها ببياناتك.» | `guest.bannerBody` mentions draft only | Restyle as a banner with a sign-in button. The "submit needs sign-in" part is true (endpoint requires auth). Hold the "return to the same step with your data" clause |
| J-Identity-NoMatch-v2 | Body «لتقديم الطلب أو حفظ مسودته يلزم تسجيل الدخول أو إنشاء حساب.» | «سيُنشأ حسابك ويُربط ببياناتك عند تقديم الطلب…», which contradicts the auth-only submit endpoint | Layout only; the copy change waits for the owner (it changes a stated policy) |
| J-Review-v2 (and variants) | Repeatable entries condensed to one line «المؤهل 1 — دكتوراه · إدارة الأعمال · …» | Full `dl` per entry | Card/grid restyle; keep the full `dl` |
| J-Blocked-v2, J-Blocked-Trainer-v2, J-Nom-Blocked-v2 | A single action button | Secondary «الذهاب إلى طلباتي» / «عرض الطلب الحالي» also shown | Keep all existing buttons |
| J-Nom-Success-v2 | Buttons «طلبات الانضمام» (inbox) + «تسجيل متقدّم آخر» | «عرض تفاصيل الطلب» (application detail) + «تسجيل متقدّم آخر» | Keep links; restyle |
| J-Schema-Unavailable-v2 | Only «الذهاب إلى طلباتي» | Only retry | Add the goToApplications `action` beside retry |
| J-Nom-Form-v2 | Breadcrumb root «طلبات الانضمام» | «صندوق الطلبات» (`nomination.breadcrumbRoot`, also used by NominationsPage) | No change unless approved |
| J-Identity-*, J-Personal-* | Date of birth via the DS DatePicker button | IdentityGate uses `TextInput type="date"` | Keep TextInput; the swap changes value handling |

### Module file list (the only files this module may edit)
frontend/src/features/applications/NewApplicationPage.tsx
frontend/src/features/applications/NewApplicationPage.module.css
frontend/src/features/applications/NewApplicationPage.test.tsx
frontend/src/features/applications/NominationFormPage.tsx
frontend/src/features/applications/Nominations.test.tsx
frontend/src/features/applications/newApplication.content.ts
frontend/src/features/applications/components/ServiceSelection.tsx
frontend/src/features/applications/components/ServiceSelection.module.css
frontend/src/features/applications/components/ApplicationFormSection.tsx
frontend/src/features/applications/components/ApplicationFormSection.module.css
frontend/src/features/applications/components/RepeatableSection.tsx
frontend/src/features/applications/components/RepeatableSection.module.css
frontend/src/features/applications/components/AttachmentSection.tsx
frontend/src/features/applications/components/AttachmentSection.module.css
frontend/src/features/applications/components/ApplicationReview.tsx
frontend/src/features/applications/components/ApplicationReview.module.css
~~frontend/src/features/applications/components/ApplicationErrorSummary.tsx~~ — moved to Phase 2 (S12), do not edit
~~frontend/src/features/applications/components/ApplicationErrorSummary.module.css~~ — moved to Phase 2 (S12), do not edit
frontend/src/features/identity/IdentityGate.tsx
frontend/src/features/identity/IdentityGate.module.css
frontend/src/features/identity/IdentityGate.test.tsx
frontend/src/features/identity/identity.content.ts

Notes on shared ownership inside this list:
- `newApplication.content.ts` is also read by AddServicePage (module 03) and NominationsPage. Edit only keys this module renders.
- `identity.content.ts` is also read by ActivationPage (`unavailable`). Do not change `unavailable.*`.
- `DynamicFieldRenderer.*` and `MultiSelectDropdown.*` are NOT in this list (shared with module 03 and profile).

## 03 Trainer portal

Paths are relative to `frontend/src/` (prefix `frontend/src/` when opening them).

**What this redesign does across the module.** Every page except the 6 result/not-found screens opens with the same
**brand page hero** (`.v2-hero.is-brand.is-page`). It is a rounded card in `--fads-ref-primary-800`, with the eyebrow in `--fads-ref-primary-200`
and white text. It holds the h1 and lead, optional actions, and an optional translucent strip: a status strip, a KPI strip,
a `dl` meta grid or a "now" line. Breadcrumbs sit above the hero, outside it. Content follows in white `Card`s
(`effect="stroke"`) with a header row (h2/h3 plus a trailing action) and dividers between list rows. On the grey page ground
(`--fads-ref-neutral-50`), the cards sit in a `max-width ~1280` column with a 24px gap. Copy is almost entirely already in the repo:
a copy diff over all 87 screens found only the new strings listed per row.
The hero itself is a **shared** change (see below). The module rows describe only what is page-specific.

Colour mapping (`.v2{--pc-*}` to tokens): primary `#1b8354` = `--fads-ref-primary-600`; 700 = `--fads-ref-primary-700`; 50/100 =
`--fads-ref-primary-50/100`; `#f7fdf9` = `--fads-ref-primary-25`; hero `#14573a` = `--fads-ref-primary-800`; eyebrow `#b8eacb` =
`--fads-ref-primary-200`; body `#f9fafb` = `--fads-ref-neutral-50`; info/warn/err surfaces = the `--fads-sys-tag-*-bg` tokens.
The translucent white (`#ffffff14`/`#ffffff29`) on the hero has **no token** (design-system gap).

### Screens
| Design file | Change | Files to change |
|---|---|---|
| TR-Home-v2 | Swap the full-bleed band for the brand hero: eyebrow, greeting, «لديك N طلبًا قيد المعالجة. عرض طلباتي» lead, status strip (classification · rating · visibility+manage link); drop avatar and CTA from band. Then CompleteProfilePrompt as info notice; grid main=[«بانتظارك» (owner decision), metrics as 4-cell stats card] side=[interview card with date tile, rating card, notifications card]; quick-links tiles card full-width last. | features/home/PortalHomePage.tsx; features/home/PortalHomePage.module.css; features/home/components/HomeMetricCard.tsx; features/home/components/HomeMetricCard.module.css; features/home/components/RatingSummary.tsx; features/home/components/RatingSummary.module.css; features/home/components/NotificationsPreview.tsx; features/home/components/NotificationsPreview.module.css; features/home/components/CompleteProfilePrompt.tsx; features/home/components/CompleteProfilePrompt.module.css; features/home/home.content.ts |
| TR-Home-v2-Empty | Same hero and status strip (classification `individualStanding`, «لا يوجد تقييم بعد», visibility). EmptyState in a Card with the existing CTA. Design omits the shortcuts below the empty state (owner decision); keep them. | features/home/PortalHomePage.tsx; features/home/PortalHomePage.module.css |
| TR-Home-v2-Error | Keep hero (eyebrow + greeting) above the error card; today PageLoadError replaces the whole page. The greeting name comes from the existing session `displayName` (auth context, no new fetch). Error card = ErrorState/PageLoadError inside Card, retry unchanged. | features/home/PortalHomePage.tsx; features/home/PortalHomePage.module.css |
| TR-Header-Account-v2 | The account menu gets a user block (avatar initials + name), icons per link, and logout in a separate end group with a danger tone. **Shared header**: see the shared table. The page behind it is TR-Home. | (shared only) |
| TR-Applications-v2 | Brand hero (title+lead, «تقديم طلب جديد» action, the 5 summary counts as a KPI strip inside hero, replacing summary Cards). Blocked Alert below hero. One Card «قائمة طلباتي»: header row = h2 + filter tools (search, status, service) inline; table; pagination inside card. Service-requests in its own Card with header action «إضافة خدمة», rows divided. | features/applications/MyApplicationsPage.tsx; features/applications/MyApplicationsPage.module.css; features/applications/components/ApplicationsFilterBar.tsx; features/applications/components/ApplicationsFilterBar.module.css; features/applications/components/ApplicationsList.tsx; features/applications/components/ApplicationsList.module.css; features/applications/components/MyServiceRequests.tsx; features/applications/components/MyServiceRequests.module.css |
| TR-Applications-v2-NoResults | Same; NoResults EmptyState sits inside the list Card under the tools (divider above). Service-requests card still shown. | features/applications/MyApplicationsPage.tsx; features/applications/MyApplicationsPage.module.css |
| TR-Applications-v2-Empty | Hero without KPI strip; EmptyState in Card gains action «تقديم طلب جديد» (existing copy + `applicationsNew` path). Today the empty state has no action. | features/applications/MyApplicationsPage.tsx; features/applications/MyApplicationsPage.module.css |
| TR-Applications-v2-Error | Hero without KPI strip; ErrorState inside Card (`role=alert`), retry unchanged. | features/applications/MyApplicationsPage.tsx; features/applications/MyApplicationsPage.module.css |
| TR-App-Draft-v2 | New branch: when `detail.status==='draft'`, the action banner reads «الإجراء المطلوب / أكمل الطلب» with a button to `applicationsNew`, and the meta shows «لم يُقدَّم بعد». The branch uses the existing status, but the list links drafts to /applications/new, so the page is unreachable for a draft (owner decision). | features/applications/ApplicationDetailPage.tsx; features/applications/ApplicationDetailPage.module.css; features/applications/components/ApplicationActionPanel.tsx; features/applications/components/ApplicationActionPanel.module.css |
| TR-App-Submitted-v2 | Breadcrumbs above the hero. Hero stack: h1 «تفاصيل الطلب» + status tag, then a 4-cell meta dl (reference, services, submitted, updated). Then full-width «مراحل الطلب» card (horizontal Steps). Then a full-width action card (ApplicationActionPanel as banner: «الإجراء المطلوب» label + h2 text). Then a 2-col grid: per-service results card, attachments card. Replaces today's summary card + main/side columns. | features/applications/ApplicationDetailPage.tsx; features/applications/ApplicationDetailPage.module.css; features/applications/components/StatusTimeline.tsx; features/applications/components/StatusTimeline.module.css; features/applications/components/ApplicationActionPanel.tsx; features/applications/components/ApplicationActionPanel.module.css |
| TR-App-Review-v2 | Same layout as Submitted (no extra). | (as Submitted) |
| TR-App-Updating-v2 | Same layout as Submitted. | (as Submitted) |
| TR-App-Interview-v2 | Action card variant: tinted header (`--fads-ref-primary-25`, dot + «الإجراء المطلوب», h2 «اختر موعد المقابلة»), then the body: deadline chip + guidance, slots as radio tiles, then a footer: «طلب موعد آخر» text link + primary «تأكيد الموعد». Logic unchanged. | features/applications/components/InterviewPanel.tsx; features/applications/components/InterviewPanel.module.css; features/applications/ApplicationDetailPage.module.css |
| TR-App-Interview-Confirm-v2 | Confirm Modal: icon halo (Modal `icon` prop), copy as today. New guidance copy «اختر الموعد الأنسب لك من المواعيد المتاحة أدناه. أمامك N أيام عمل لاختيار موعدك.» if it differs from current. | features/applications/ApplicationDetailPage.tsx; features/applications/applicationDetail.content.ts |
| TR-App-Interview-Confirmed-v2 | Action card body: key-value «موعد مقابلتك» / «رقم المقابلة», inline info «سيصلك رابط الاجتماع…», footer line «إن طرأ ما يمنعك… طلب موعد آخر». | features/applications/components/InterviewPanel.tsx; features/applications/components/InterviewPanel.module.css |
| TR-App-Reschedule-v2 | Reschedule Modal with halo icon + labelled Textarea; restyle only. | features/applications/components/InterviewPanel.tsx; features/applications/components/InterviewPanel.module.css |
| TR-App-Reschedule-Pending-v2 | Pending notice moves from an Alert into the action card body (title as h2, «ملاحظتك» note box). | features/applications/components/InterviewPanel.tsx; features/applications/components/InterviewPanel.module.css |
| TR-App-Interview-Done-v2 | Same as Submitted. | (as Submitted) |
| TR-App-Accreditation-v2 | Same as Submitted; Steps keeps the 'exempted' description «مستثنى من المقابلة». | (as Submitted) |
| TR-App-Approved-v2 | Same as Submitted. | (as Submitted) |
| TR-App-BankData-v2 | BankDataSection rendered as action-card body: title «اعتماد مبدئي — …», info box, 2-col form, footer save button. Restyle wrapper; the form logic is unchanged. | features/applications/ApplicationDetailPage.tsx; features/applications/ApplicationDetailPage.module.css; features/profile/components/BankDataSection.tsx; features/profile/components/BankDataSection.module.css |
| TR-App-Agreement-v2 | Action card with header (h2 «قرارك على الاتفاقية» + guidance) and footer of the 3 decision buttons, full width above. AgreementPreviewCard becomes a full-width card with a header row (title + sent date + «تنزيل الاتفاقية» button) and a terms grid. Then the per-service/attachments grid. | features/applications/components/AgreementDecisionPanel.tsx; features/applications/components/AgreementDecisionPanel.module.css; features/applications/components/AgreementPreviewCard.tsx; features/applications/components/AgreementPreviewCard.module.css; features/applications/ApplicationDetailPage.tsx; features/applications/ApplicationDetailPage.module.css |
| TR-App-Agreement-Sign-v2 | Sign Modal: halo icon, labelled full-name field, footer buttons. Restyle only. | features/applications/components/AgreementDecisionPanel.tsx; features/applications/components/AgreementDecisionPanel.module.css |
| TR-App-Agreement-Modify-v2 | Modification Modal restyle (halo, Textarea). | features/applications/components/AgreementDecisionPanel.tsx; features/applications/components/AgreementDecisionPanel.module.css |
| TR-App-Agreement-Modify-Sent-v2 | `modification-requested` notice moves from the side-column Alert into the action card (h2 = notice, «ملاحظتك» note box); agreement card follows. | features/applications/ApplicationDetailPage.tsx; features/applications/ApplicationDetailPage.module.css |
| TR-App-Agreement-Reject-v2 | Reject Modal: danger halo, acknowledgement Checkbox; restyle only. | features/applications/components/AgreementDecisionPanel.tsx; features/applications/components/AgreementDecisionPanel.module.css |
| TR-App-Active-v2 | Design shows «حالة المزامنة» + tag inside the action card. Owner decision (§0.9 keeps sync separate). Safe part: same Submitted layout, SyncBanner placed directly under hero/action card, success tones. | features/applications/ApplicationDetailPage.tsx; features/applications/ApplicationDetailPage.module.css; features/applications/components/SyncBanner.tsx |
| TR-App-Rejected-v2 | Rejection reason moves from the Alert under the summary into the action card (h2 «سبب عدم القبول», body = reason with lang/dir/bdi kept). | features/applications/ApplicationDetailPage.tsx; features/applications/ApplicationDetailPage.module.css |
| TR-App-Closed-v2 | `declined` notice moves into the banner-style action card (no tint), instead of the side-column Alert. | features/applications/ApplicationDetailPage.tsx; features/applications/ApplicationDetailPage.module.css |
| TR-App-NotFound-v2 | Breadcrumbs + EmptyState in Card with back button (no hero); today it is PageLoadError. Restyle via the page's 404 branch (keep the PageLoadError copy/keys). | features/applications/ApplicationDetailPage.tsx; features/applications/ApplicationDetailPage.module.css |
| TR-AddSvc-v2 | Brand hero (title+lead), breadcrumbs above. A single Card holding three numbered step groups (1 current services as tags + «المصدر: النظام الرسمي»; 2 service choice; 3 delta fields 2-col), then the footer with «إرسال الطلب» at the end. Today it is three separate cards with ItemIcon heads. The service choice is drawn as tiles, which FADS lacks (gap): keep `RadioGroup`. | features/applications/AddServicePage.tsx; features/applications/AddServicePage.module.css |
| TR-AddSvc-Confirm-v2 | Confirm Modal with halo icon; restyle only. | features/applications/AddServicePage.tsx; features/applications/AddServicePage.module.css |
| TR-AddSvc-Success-v2 | Result card: centred halo icon (success), h1, «رقم طلبك» ref, note, two buttons. Today it is a success Alert + h1 in a prose container. | features/applications/AddServicePage.tsx; features/applications/AddServicePage.module.css |
| TR-AddSvc-Pending-v2 | Same as TR-AddSvc-v2; `errors.pending` shown as field error under the service group. | features/applications/AddServicePage.tsx; features/applications/AddServicePage.module.css |
| TR-AddSvc-None-v2 | Same card; group 2 shows the noneAvailable text, no group 3/footer. | features/applications/AddServicePage.tsx; features/applications/AddServicePage.module.css |
| TR-AddSvc-NoAgreement-v2 | Result card (warning halo), ref, body, «الذهاب إلى طلباتي» button — replaces warning Alert. | features/applications/AddServicePage.tsx; features/applications/AddServicePage.module.css |
| TR-AddSvc-NotEligible-v2 | Result card (neutral/warning halo) «غير متاح» + back button — replaces warning Alert + centered row. | features/applications/AddServicePage.tsx; features/applications/AddServicePage.module.css |
| TR-AddSvc-Unavailable-v2 | Result card with retry + back buttons (today PageLoadError). Keep retry handler. | features/applications/AddServicePage.tsx; features/applications/AddServicePage.module.css |
| TR-Eng-Offers-v2 | Brand hero. The tabs strip with counts is an owner decision. Intro line with icon. OfferCard becomes a two-column card: main = number badge, `ASR — المقعد` index, SLA chip, fee tag, h2 programme, guidance, «بيانات البرنامج والخطة» facts grid with icons; side = warning box + accept/reject buttons. | features/engagements/MyEngagementsPage.tsx; features/engagements/MyEngagementsPage.module.css; features/engagements/components/OfferCard.tsx; features/engagements/components/OfferCard.module.css |
| TR-Eng-Accept-v2 | Accept Modal with halo icon; restyle only. | features/engagements/components/OfferCard.tsx; features/engagements/components/OfferCard.module.css |
| TR-Eng-Reject-v2 | Reject Modal with danger halo; restyle only. | features/engagements/components/OfferCard.tsx; features/engagements/components/OfferCard.module.css |
| TR-Eng-Accepted-v2 | acceptedTitle success Alert directly under intro, then offers EmptyState in Card. Position only. | features/engagements/MyEngagementsPage.tsx; features/engagements/MyEngagementsPage.module.css |
| TR-Eng-Rejected-v2 | As Accepted with rejectedTitle Alert. | features/engagements/MyEngagementsPage.tsx; features/engagements/MyEngagementsPage.module.css |
| TR-Eng-Gone-v2 | goneTitle Alert under intro, the offer card still listed; restyle only. | features/engagements/MyEngagementsPage.tsx; features/engagements/MyEngagementsPage.module.css |
| TR-Eng-Confirmed-v2 | EngagementCard: header row (icon, programme + index, lifecycle tag, «تأكَّد في …» meta, «متابعة التنفيذ» button), then the material sub-panel (status chip, upload prompt + «رفع المادة العلمية»). The design drops PlanDetailsList/prospectus from this card (owner decision). Align the `confirmedAt` copy («تأكَّد في»). | features/engagements/components/EngagementCard.tsx; features/engagements/components/OfferCard.module.css; features/engagements/engagements.content.ts |
| TR-Eng-Past-v2 | Design: a table (programme+index, status tag, date range, action), tabbed (owner decision). Safe: restyle past cards in the compact Confirmed style. | features/engagements/MyEngagementsPage.tsx; features/engagements/MyEngagementsPage.module.css; features/engagements/components/EngagementCard.tsx |
| TR-Eng-Offers-Empty-v2 | EmptyState in Card under intro; restyle. | features/engagements/MyEngagementsPage.tsx; features/engagements/MyEngagementsPage.module.css |
| TR-Eng-Confirmed-Empty-v2 | Same. | (as Offers-Empty) |
| TR-Eng-Past-Empty-v2 | Same. | (as Offers-Empty) |
| TR-Eng-Error-v2 | Hero kept, ErrorState in Card (today PageLoadError replaces the page). Retry unchanged. | features/engagements/MyEngagementsPage.tsx; features/engagements/MyEngagementsPage.module.css |
| TR-Eng-Detail-v2 | Breadcrumbs above. The brand hero stack holds h1 «متابعة الارتباط» + lifecycle tag, a meta strip (programme, index, «تأكَّد في»), and a "now" line (existing lifecycle note), replacing the summary Card. Sections become cards with an icon header row (`v2-sec-h`): plan facts grid, venue card (city/link). The withdrawal card is last (icon + h2 + button). The tabs are an owner decision. | features/execution/EngagementDetailPage.tsx; features/execution/EngagementDetailPage.module.css |
| TR-Eng-Detail-Online-v2 | scheduleChanged warning Alert placed between hero and sections; meeting-link-pending text + disabled-looking «فتح الجلسة» only if a link exists today (keep current Link logic); «لا يمكن الاعتذار…» line in withdrawal card. | features/execution/EngagementDetailPage.tsx; features/execution/EngagementDetailPage.module.css |
| TR-Eng-Detail-Enrolment-v2 | Enrolment card: count + restriction note, names as avatar-initial chips grid, «… و16 آخرين», source line. Today it is a plain list in the combined enrolment/attendance card. | features/execution/EngagementDetailPage.tsx; features/execution/EngagementDetailPage.module.css |
| TR-Eng-Detail-Attendance-v2 | Attendance as its own card (per-day rows); today it is an h3 inside the enrolment card. | features/execution/EngagementDetailPage.tsx; features/execution/EngagementDetailPage.module.css |
| TR-Eng-Detail-Evaluations-v2 | Evaluations card: info box with the new copy «تصل هذه التقييمات مباشرة من نظام MTM بقيمها كما وردت، وهي ليست التقييم العام المحتسب في ملفك.» (check it against the current note), then score + stars rows. | features/execution/EngagementDetailPage.tsx; features/execution/EngagementDetailPage.module.css; features/execution/execution.content.ts |
| TR-Eng-Detail-Unavailable-v2 | Per-layer «غير متاحة حاليًا» shown as muted value in facts/venue; same layout. | features/execution/EngagementDetailPage.tsx; features/execution/EngagementDetailPage.module.css |
| TR-Eng-Withdraw-v2 | Design: a withdrawal **dialog** (radio reasons + Textarea + warning) opened from the card button. Today TerminationPanel renders inline (it is shared with staff), so the dialog is an owner decision. Safe part: the trigger button sits in the withdrawal card at the end, and the inline panel renders inside that card. | features/execution/EngagementDetailPage.tsx; features/execution/EngagementDetailPage.module.css |
| TR-Eng-Withdrawn-v2 | Hero tag/now-line for the terminated lifecycle; doneTitle Alert under hero; withdrawal card shows the "cannot withdraw" line. TerminationSummary placement only. | features/execution/EngagementDetailPage.tsx; features/execution/EngagementDetailPage.module.css |
| TR-Eng-Withdraw-Deadline-v2 | Deadline-passed info Alert under hero (from TerminationPanel/page); restyle/position only. | features/execution/EngagementDetailPage.tsx; features/execution/EngagementDetailPage.module.css |
| TR-Eng-Detail-Completed-v2 | Same layout; completed tag + now line. | features/execution/EngagementDetailPage.tsx; features/execution/EngagementDetailPage.module.css |
| TR-Eng-Detail-Cancelled-v2 | Same; cancellation reason Alert (TerminationSummary) under hero. | features/execution/EngagementDetailPage.tsx; features/execution/EngagementDetailPage.module.css |
| TR-Eng-Detail-NotFound-v2 | Breadcrumbs + EmptyState in Card with back button (no hero). Body copy «تعذّر العثور على هذا الارتباط.» is new. | features/execution/EngagementDetailPage.tsx; features/execution/EngagementDetailPage.module.css; features/execution/execution.content.ts |
| TR-Subs-v2 | Brand hero. Each submission becomes a Card: header row (icon, «المادة العلمية — programme», index · «فُتح باب الرفع في …», status tag), then the body: note, upload box (bordered panel with head «رفع الملف», FileUploader, «رفع الملف» button, hint). The status Alerts become inline boxes. SubmissionRounds is shared (see below). | features/submissions/MySubmissionsPage.tsx; features/submissions/MySubmissionsPage.module.css |
| TR-Subs-Changes-v2 | changesRequested box + reviewer note box above upload panel; restyle. | features/submissions/MySubmissionsPage.tsx; features/submissions/MySubmissionsPage.module.css |
| TR-Subs-Approved-v2 | approvedTitle success box; no upload panel; restyle. | features/submissions/MySubmissionsPage.tsx; features/submissions/MySubmissionsPage.module.css |
| TR-Subs-Errors-v2 | File errors as an error list (`v2-errs`) under the upload row, then an error box; restyle the existing per-file error Alert. | features/submissions/MySubmissionsPage.tsx; features/submissions/MySubmissionsPage.module.css |
| TR-Subs-Empty-v2 | Hero + EmptyState in Card; restyle. | features/submissions/MySubmissionsPage.tsx; features/submissions/MySubmissionsPage.module.css |
| TR-Ent-v2 | Brand hero (title + intro). ERP sourceNote becomes an info box under the hero. Table in Card with columns reordered: programme, PO, agreement, status, amount, date. noDisputeNote becomes a plain foot note under the card, replacing the Alert. Status tones stay neutral (owner decision). | features/entitlements/MyEntitlementsPage.tsx |
| TR-Ent-Empty-v2 | Hero + info box + EmptyState in Card + foot note; restyle. | features/entitlements/MyEntitlementsPage.tsx |
| TR-Notif-v2 | Brand hero; inbox as ONE Card with divided rows (icon tile, title, «جديد» tag, body via LinkifiedText, date) instead of one Card per item; wider container. **Shared with staff**: see the shared table. | (shared only) |
| TR-Notif-Empty-v2 | Hero + EmptyState in Card. Shared file. | (shared only) |
| TR-Notif-Error-v2 | Hero + ErrorState in Card. Shared file. | (shared only) |
| TR-Notif-Loading-v2 | Hero + skeleton inside Card. Shared file. | (shared only) |
| TR-Profile-v2 | ProfileHeader becomes the brand hero: h1 «ملفي الشخصي» + lead, then the identity strip (avatar, name, «التصنيف: …», email, score pill). Today it is a pattern hero with the name as h1. Tabs styled as a pill strip. Overview: 2-col split, main stack = fields form card, bio, certificates, CV; side = sticky «بيانات غير قابلة للتعديل» card (LockedFactsSection). Collapsing and moving contracts are owner decisions. | features/profile/MyProfilePage.tsx; features/profile/MyProfilePage.module.css; features/profile/components/ProfileHeader.tsx; features/profile/components/ProfileHeader.module.css; features/profile/components/ProfileSection.tsx; features/profile/components/ProfileSection.module.css; features/profile/components/LockedFactsSection.tsx; features/profile/components/LockedFactsSection.module.css; features/profile/components/ProfileFieldsForm.tsx; features/profile/components/ProfileFieldsForm.module.css; features/profile/components/BioSection.tsx; features/profile/components/BioSection.module.css; features/profile/components/CertificatesSection.tsx; features/profile/components/CertificatesSection.module.css; features/profile/profile.content.ts |
| TR-Profile-BankData-v2 | Bank-data card leads the main stack (same as today, restyled as form card with footer). | features/profile/MyProfilePage.tsx; features/profile/components/BankDataSection.tsx; features/profile/components/BankDataSection.module.css |
| TR-Profile-Request-Change-v2 | Change-request Modal: halo icon, title «طلب تغيير: {field}», label «القيمة الجديدة لـ{field}» (new copy). The «طلب تغيير» link sits beside each read-only value in the `ro` grid. | features/profile/MyProfilePage.tsx; features/profile/components/ProfileFieldsForm.tsx; features/profile/components/ProfileFieldsForm.module.css; features/profile/profile.content.ts |
| TR-Profile-Bio-Draft-v2 | Bio card: «الحالة» row + tag, Textarea, footer with «اقترح نبذة من سيرتي الذاتية» link + submit. Restyle. | features/profile/components/BioSection.tsx; features/profile/components/BioSection.module.css |
| TR-Profile-Bio-Pending-v2 | Same card, pending tag + info box. | features/profile/components/BioSection.tsx; features/profile/components/BioSection.module.css |
| TR-Profile-Bio-Returned-v2 | Same card, returned tag + reviewer-note box. | features/profile/components/BioSection.tsx; features/profile/components/BioSection.module.css |
| TR-Profile-Not-Accredited-v2 | notAccredited Alert moves to page level (between tabs and split), body copy changes to «صلاحيتك كمدرب جاءت من سجلك في الأكاديمية، ولم تُستكمل بعد إجراءات الاعتماد في هذه المنصة. الحقول المعبّأة من سجل الأكاديمية مقفلة.». The hero shows «لا يوجد تقييم بعد» pill. | features/profile/MyProfilePage.tsx; features/profile/MyProfilePage.module.css; features/profile/components/ProfileHeader.tsx; features/profile/profile.content.ts |
| TR-Profile-Services-v2 | «النطاق المعتمد» card with two sub-blocks (services, specialisations) each with a count + tags (`v2-scope2`). Restyle. | features/profile/MyProfilePage.tsx; features/profile/MyProfilePage.module.css |
| TR-Profile-Programs-v2 | Programs as year-grouped timeline (`v2-tl`) in a card. Below it, a 2-col grid of «سجلات أخرى في الأكاديمية» (AcademyRecordList) and «عقود التدريب في الأكاديمية» (AcademyContracts, new note copy). The move of both into this tab is an owner decision. Safe: timeline restyle only. | features/profile/MyProfilePage.tsx; features/profile/MyProfilePage.module.css; features/profile/components/AcademyRecordList.tsx; features/profile/components/AcademyRecordList.module.css; features/profile/components/AcademyContracts.tsx; features/profile/components/AcademyContracts.module.css; features/profile/profile.content.ts |
| TR-Profile-Ratings-v2 | Ratings card: big score + stars + last-updated, then per-programme list with stars. Restyle. | features/profile/components/RatingsSection.tsx; features/profile/components/RatingsSection.module.css |
| TR-Profile-Visibility-v2 | Visibility card: explanation, switch row (label + current state), restyle. | features/profile/components/VisibilityConsent.tsx; features/profile/components/VisibilityConsent.module.css |
| TR-Profile-Consent-v2 | Consent Modal with halo icon; restyle. | features/profile/MyProfilePage.tsx |
| TR-Profile-Visibility-NA-v2 | Switch row replaced by info box when `!established` (today: disabled switch + explanation). Restyle; condition unchanged. | features/profile/components/VisibilityConsent.tsx; features/profile/components/VisibilityConsent.module.css |
| TR-Profile-Error-v2 | Design shows the hero with identity data, but no profile data exists on error. Safe: hero title/lead only, then ErrorState in Card; today it is PageLoadError. | features/profile/MyProfilePage.tsx; features/profile/MyProfilePage.module.css |

### Needs owner decision
| Screen(s) | Design wants | Today | Safe visual part planned |
|---|---|---|---|
| TR-Home-v2, TR-Header-Account-v2 | «بانتظارك» to-do list: pending offers (with SLA), agreement awaiting decision, interview slot to pick, material awaiting upload, draft to complete, each with a CTA | `PortalHomeDto` carries none of it except `upcomingInterview` and a `requiresAction` count. Offers, agreement, material and draft items need a new API/DTO field, so this is not UI-only. No copy exists. | Everything else on Home. Leave no placeholder for the list. |
| TR-Home-v2-Empty | No quick-links block under the empty state | Shortcuts shown under EmptyState | Keep shortcuts, restyled as tiles |
| TR-Eng-Offers/Confirmed/Past(-Empty), Accepted, Rejected, Gone, Error | Offers / confirmed / past as **tabs** with counts; past as a **table** | Stacked sections; past as cards | Hero, intro lines, restyled offer and engagement cards, sections still stacked |
| TR-Eng-Confirmed-v2 | Confirmed card without plan details / prospectus (compact) | EngagementCard shows PlanDetailsList + ProspectusFile | Keep the details, restyle the header and material panel |
| TR-Eng-Detail-* (all 12) | **Tabs**: plan / enrolment / attendance / evaluations; withdrawal card below tabs | Stacked cards | Hero + section cards with icon headers, stacked in the same order; attendance split into its own card |
| TR-Eng-Withdraw-v2 | Withdrawal in a **dialog** | Inline `TerminationPanel` (shared with staff de-linking) | Panel restyled in place inside the withdrawal card |
| TR-App-Active-v2 | Sync status **inside the action card** | Separate `SyncBanner` (§0.9: sync is separate from business status) | Keep SyncBanner, positioned under the action card |
| TR-App-Draft-v2 | Detail page for a draft with «أكمل الطلب» | Draft rows link straight to `/applications/new`, so the detail page is never reached for a draft | Add the inert draft branch on the detail page (existing `status`). The list link is unchanged unless approved. |
| TR-App-* (Active, Approved) | No «إضافة خدمة» button on the detail page | The accredited detail shows it (EH-TP-06 entry, BR-0110) | Keep it, in the hero actions slot |
| TR-Profile-v2 (+ BankData, Bio-*, Not-Accredited, Request-Change) | Overview sections as **collapsible accordions** | Always-expanded cards | 2-col split + sticky locked-facts side card, sections expanded |
| TR-Profile-Programs-v2 | AcademyContracts and AcademyRecordList **moved to the Programs tab** | Contracts sit beside «حالة الاتفاقية» in the locked-facts card on purpose (P-266 comment); records sit in ProfileFieldsForm | Restyle in place; programme timeline restyle only |
| TR-Ent-v2 | Status tags toned per status (مصروف success, قيد الصرف info) | All ERP statuses toned neutral on purpose (Q27: platform enumerates none) | Column reorder + layout; neutral tags |
| TR-Subs-* | Review log collapsed under «سجل المراجعة» | Always visible (SubmissionRounds, shared with staff review page) | Card/upload-panel restyle; rounds list visible |

### Module file list (the only files this module may edit)
features/home/PortalHomePage.tsx
features/home/PortalHomePage.module.css
features/home/home.content.ts
features/home/components/CompleteProfilePrompt.tsx
features/home/components/CompleteProfilePrompt.module.css
features/home/components/HomeMetricCard.tsx
features/home/components/HomeMetricCard.module.css
features/home/components/NotificationsPreview.tsx
features/home/components/NotificationsPreview.module.css
features/home/components/RatingSummary.tsx
features/home/components/RatingSummary.module.css
features/applications/MyApplicationsPage.tsx
features/applications/MyApplicationsPage.module.css
features/applications/myApplications.content.ts (additive keys only — read by many staff features)
features/applications/components/ApplicationsFilterBar.tsx
features/applications/components/ApplicationsFilterBar.module.css
features/applications/components/ApplicationsList.tsx
features/applications/components/ApplicationsList.module.css
features/applications/components/MyServiceRequests.tsx
features/applications/components/MyServiceRequests.module.css
features/applications/ApplicationDetailPage.tsx
features/applications/ApplicationDetailPage.module.css
features/applications/applicationDetail.content.ts
features/applications/components/StatusTimeline.tsx
features/applications/components/StatusTimeline.module.css
features/applications/components/ApplicationActionPanel.tsx
features/applications/components/ApplicationActionPanel.module.css
features/applications/components/InterviewPanel.tsx
features/applications/components/InterviewPanel.module.css
features/applications/components/AgreementDecisionPanel.tsx
features/applications/components/AgreementDecisionPanel.module.css
features/applications/components/AgreementPreviewCard.tsx
features/applications/components/AgreementPreviewCard.module.css
features/applications/components/SyncBanner.tsx
features/applications/AddServicePage.tsx
features/applications/AddServicePage.module.css
features/applications/addService.content.ts
features/engagements/MyEngagementsPage.tsx
features/engagements/MyEngagementsPage.module.css
features/engagements/engagements.content.ts (additive keys only)
features/engagements/components/OfferCard.tsx
features/engagements/components/OfferCard.module.css
features/engagements/components/EngagementCard.tsx
features/execution/EngagementDetailPage.tsx
features/execution/EngagementDetailPage.module.css
features/execution/execution.content.ts
features/submissions/MySubmissionsPage.tsx
features/submissions/MySubmissionsPage.module.css
features/submissions/submissions.content.ts (additive keys only)
features/entitlements/MyEntitlementsPage.tsx
features/entitlements/entitlements.content.ts (additive keys only)
features/profile/MyProfilePage.tsx
features/profile/MyProfilePage.module.css
features/profile/profile.content.ts (additive keys only — read by staff TrainerProfilePage)
features/profile/components/ProfileHeader.tsx
features/profile/components/ProfileHeader.module.css
features/profile/components/ProfileSection.tsx
features/profile/components/ProfileSection.module.css
features/profile/components/LockedFactsSection.tsx
features/profile/components/LockedFactsSection.module.css
features/profile/components/ProfileFieldsForm.tsx
features/profile/components/ProfileFieldsForm.module.css
features/profile/components/BankDataSection.tsx
features/profile/components/BankDataSection.module.css
features/profile/components/BioSection.tsx
features/profile/components/BioSection.module.css
features/profile/components/CertificatesSection.tsx
features/profile/components/CertificatesSection.module.css
features/profile/components/RatingsSection.tsx
features/profile/components/RatingsSection.module.css
features/profile/components/VisibilityConsent.tsx
features/profile/components/VisibilityConsent.module.css
features/profile/components/AcademyRecordList.tsx
features/profile/components/AcademyRecordList.module.css
features/profile/components/AcademyContracts.tsx
features/profile/components/AcademyContracts.module.css

## 04 Staff: request flow

Paths below are relative to `frontend/src/` unless they start with `frontend/`.
The designs were rendered from our DOM: the Arabic copy on every screen already exists in the
content files (checked by grep for each heading, dialog title and banner). Only the strings
called out as **new copy** are missing. The redesign is mostly the `v2-*` visual layer: the
branded hero, the two-column split with a side action column, card headers with icon tiles,
and steppers.

Patterns shared by most rows (named once here, referred to by letter in the table):

- **[H] Branded application hero.** A `v2-tphero`: dark-green card with the brand pattern,
  XL avatar, eyebrow = stage name (the existing `content.eyebrow`: «الفرز الأولي» / «تقييم
  المقابلة» / «لجنة الاعتماد» / «إعداد الاتفاقية»), name h1, status tag and SLA chip, then a
  labelled meta row (رقم الطلب / الخدمات المطلوبة / تاريخ التقديم / مصدر الطلب). Today this
  is the plain `RecordHead` with unlabelled meta, so it needs a **shared** RecordHead variant
  (see Shared). The module edit passes `eyebrow` and labelled meta pairs, using existing copy
  (`submittedOn`, `sources`, and so on). The label strings «رقم الطلب» and «الخدمات المطلوبة»
  are **new copy** in each feature's content file unless the shared variant takes the labels.
- **[S] Stage stepper «مراحل الطلب».** It sits in a card under the hero (التقديم · المراجعة ·
  المقابلة · الاعتماد · الاتفاقية · مكتمل). The staff DTOs have no `timeline` (only the
  trainer-side `ApplicationDetailDto` does), so it is **owner decision / data**. It is not
  planned as a module edit.
- **[P] Page split.** `v2-split`: a main column on the start side and a side column of about
  1/3 on the end side, holding the action card (decision, vote, sign) and the gate or status
  card. Cards get the `v2-card-h v2-ph` header: an `IconTile` plus an h2 and a muted help
  line, which is the existing `Panel` with `icon` and `description`. Where the action moves
  into the side column, see Owner decision #1.
- **[D] Dialogs.** Every confirm dialog in the designs already exists as a DS `Modal` with
  matching copy. The visual change is limited to button order and placement, and the
  destructive confirm uses `Button destructive`.

### Screens
| Design file | Change | Files to change |
|---|---|---|
| SR-Home-v2 | Branded hero with eyebrow, greeting and open summary, holding the 5 KPI tiles as one joined strip (`v2-kpis`). Grid: «بانتظار إجرائك» list (reschedules + declined offers + awaiting screening rows), SLA as table (`SlaPerformance`), distribution bars, upcoming interviews, «أحدث الطلبات» (data.recent), «روابط سريعة» (existing `dashboard.quickLinks` copy). | features/internal/InternalDashboardPage.tsx; features/internal/InternalDashboardPage.module.css; features/internal/components/MetricTile.tsx; features/internal/components/MetricTile.module.css; features/internal/components/DashboardWorkQueue.tsx; features/internal/components/DashboardWorkQueue.module.css; features/internal/components/InterviewAgenda.tsx; features/internal/components/DeclinedOffers.tsx; features/internal/components/SlaPerformance.tsx; features/internal/components/SlaPerformance.module.css; features/internal/components/StageDistribution.tsx; features/internal/components/StageDistribution.module.css; features/internal/internal.content.ts |
| SR-Home-Error-v2 | Keep hero (eyebrow + greeting + subtitle) and show the error as an in-page card (`ErrorState`, error icon, «إعادة المحاولة») instead of replacing the whole page with `PageLoadError`. The open-count line can't render (data null). The `describeLoadFailure` 403 wording is kept. | features/internal/InternalDashboardPage.tsx; features/internal/InternalDashboardPage.module.css |
| SR-Requests-v2 | Branded page hero (title, lead, on-colour «تسجيل متقدّم جديد» button). Status filter becomes a tab strip (DS `Tabs`/`ContentSwitcher`) bound to the same `filters.status`. Search + count tag in a toolbar. Table: ref with icon, avatar + name, service tags, status tag, date, age, primary «فتح» for submitted rows. Counts per tab: see owner decision. | features/internal/ApplicationInboxPage.tsx; features/internal/ApplicationInboxPage.module.css; features/internal/components/InboxList.tsx; features/internal/components/InboxList.module.css; features/internal/internal.content.ts |
| SR-Requests-Interview-v2 | Same page with the «مقابلة مجدولة» tab active. No extra change beyond SR-Requests. | (as SR-Requests) |
| SR-Requests-NoResults-v2 | `EmptyState` (search icon, neutral tile) inside the results card under the toolbar, with a secondary «مسح التصفية». Copy exists (`inbox.noResults`). Visual only. | features/internal/ApplicationInboxPage.tsx; features/internal/ApplicationInboxPage.module.css |
| SR-Requests-Empty-v2 | `EmptyState` in the card. The design hides the search toolbar when there are no rows at all. Copy exists. | features/internal/ApplicationInboxPage.tsx |
| SR-Requests-Error-v2 | Error `ErrorState` in a card below the tabs (toolbar hidden). Copy exists. | features/internal/ApplicationInboxPage.tsx |
| SR-Nominations-v2 | Breadcrumbs above a branded page hero. The search field and results table sit in one card (`v2-sres`). User id in mono. The «مدرب معتمد» (`approved-trainer`) tag becomes `success` (today `warning`). | features/applications/NominationsPage.tsx; features/applications/NominationsPage.module.css |
| SR-Nominations-None-v2 | `EmptyState` (search icon) inside the same card under the field. Copy exists (`noResultsTitle/Body`). | features/applications/NominationsPage.tsx; features/applications/NominationsPage.module.css |
| SR-App-v2 | [H] + [S]. Tabs (النتيجة الموضوعية / بيانات الطلب / المرفقات + count) as the main column, decision card in the side column [P]. Score cards: score/100 big number, decorative meter bar vs threshold, «الحد الأدنى» line, criteria table. Insight card with info tag. | features/screening/ScreeningDetailPage.tsx; features/screening/ScreeningDetailPage.module.css; features/screening/components/ServiceScorePanel.tsx; features/screening/components/ServiceScorePanel.module.css; features/screening/components/QualitativeInsightPanel.tsx; features/screening/components/QualitativeInsightPanel.module.css; features/screening/components/ScreeningDecisionPanel.tsx; features/screening/components/ScreeningDecisionPanel.module.css; features/screening/screening.content.ts |
| SR-App-Errors-v2 | Error summary (`errorsHeading`) at the top of the side decision card. Per-path inline errors under the slot/reason fields. Copy exists. Visual only. | features/screening/components/ScreeningDecisionPanel.tsx; features/screening/components/ScreeningDecisionPanel.module.css |
| SR-App-Accept-v2 | [D] Accept confirm Modal. Copy and logic exist. Only the decision-card footer changes: full-width primary «قبول الطلب» above a destructive-outline «رفض الطلب». | features/screening/components/ScreeningDecisionPanel.tsx; features/screening/components/ScreeningDecisionPanel.module.css |
| SR-App-Reject-v2 | [D] Reject Modal with the reason select inside. This matches today (reason select in the reject modal). None beyond [D]. | features/screening/components/ScreeningDecisionPanel.tsx |
| SR-App-Recorded-v2 | Recorded decision becomes a full-width success banner (`v2-banner2 is-ok`: icon, title, «· بواسطة … في …» line) above the tabs. The page becomes single-column (no side card). | features/screening/components/RecordedDecision.tsx; features/screening/components/RecordedDecision.module.css; features/screening/ScreeningDetailPage.tsx; features/screening/ScreeningDetailPage.module.css |
| SR-App-Rejected-v2 | Same banner in error tone with the reason. | features/screening/components/RecordedDecision.tsx; features/screening/components/RecordedDecision.module.css |
| SR-App-Data-v2 | «بيانات الطلب» tab: each section becomes a collapsible card (icon + h2 + chevron) with a 2-column label/value grid. Today it is an `Accordion` plus `FieldList`. Attachments become a file list with «معاينة» secondary buttons. | features/screening/components/ApplicationSectionsReview.tsx; features/screening/components/ApplicationSectionsReview.module.css; features/screening/components/ScreeningAttachments.tsx; features/screening/components/ScreeningAttachments.module.css |
| SR-App-Low-v2 | Below-threshold score card: error tag «دون الحد الأدنى», error-tone meter, note «مؤشر للعرض فقط…». Insight-unavailable shown as a ghost/empty card. SLA chip in error tone (overdue). | features/screening/components/ServiceScorePanel.tsx; features/screening/components/ServiceScorePanel.module.css; features/screening/components/QualitativeInsightPanel.tsx; features/screening/components/QualitativeInsightPanel.module.css |
| SR-App-Later-v2 | The "already screened" notice and the next-stage link merge into one info banner (`v2-banner2 is-info`) with a primary button. Today they are an Alert plus a separate Panel. Single column. | features/screening/ScreeningDetailPage.tsx; features/screening/ScreeningDetailPage.module.css |
| SR-App-NotFound-v2 | Breadcrumb «طلبات الانضمام» plus a card with `EmptyState` (search icon), `notFoundBody` and a primary «العودة إلى طلبات الانضمام». Today it uses `PageLoadError` with a secondary button. Visual only. | features/screening/ScreeningDetailPage.tsx |
| SR-Int-Awaiting-v2 | [H] (eyebrow «تقييم المقابلة») + [S]. The ticket moves out of the head into its own «تذكرة المقابلة» card (phase tag, «إعادة الجدولة», dl: number, time, services, meeting link or pending text). The evaluation gate is an empty-state card. Committee responses go in the side column. | features/interviews/InterviewEvaluationPage.tsx; features/interviews/InterviewEvaluationPage.module.css; features/interviews/components/CommitteeResponseList.tsx; features/interviews/components/CommitteeResponseList.module.css |
| SR-Int-ReschedReq-v2 | The applicant's reschedule request is a warning banner above the ticket, with a «إعادة الجدولة» action inside it. Copy exists. | features/interviews/InterviewEvaluationPage.tsx; features/interviews/InterviewEvaluationPage.module.css |
| SR-Int-Scheduled-v2 | Same as Awaiting with the «لم يحن موعد المقابلة بعد» gate. Visual only. | features/interviews/InterviewEvaluationPage.tsx |
| SR-Int-Evaluate-v2 | Evaluation card: the scale legend (1–5 meanings from the existing `ratingScale`) at the top, then one card per service with an «X من 10» rated counter (**new copy**, derived from form state). Each criterion row shows its weight and a 1–5 control (see owner decision #4). Footer: «لم أحضر المقابلة» secondary + «إرسال التقييم» primary. | features/interviews/components/InterviewEvaluationForm.tsx; features/interviews/components/InterviewEvaluationForm.module.css; features/interviews/interviews.content.ts |
| SR-Int-NotAttend-v2 | [D] «تأكيد عدم الحضور» Modal. Copy exists. None beyond [D]. | features/interviews/components/InterviewEvaluationForm.tsx |
| SR-Int-Reschedule-v2 | [D] Reschedule Modal: numbered slot rows («الموعد 1»), «إضافة موعد», optional note, ticket-number note. The date-picker look is owner decision #5. | features/interviews/components/RescheduleDialog.tsx; features/interviews/components/RescheduleDialog.module.css; features/interviews/components/InterviewSlotsField.tsx; features/interviews/components/InterviewSlotsField.module.css |
| SR-Int-NoShow-v2 | Result card with the "all absent" alert. Decision card offers «رفض مباشر» + «إعادة الجدولة». The rescheduled-count tag moves into the ticket card. Restyle only; the whole-request framing is owner decision #2. | features/interviews/components/InterviewResultPanel.tsx; features/interviews/components/InterviewResultPanel.module.css; features/interviews/components/PostInterviewDecisionPanel.tsx; features/interviews/components/PostInterviewDecisionPanel.module.css |
| SR-Int-Submitted-v2 | Success banner «تم تسجيل تقييمك» at the top. Result card shows a «النتيجة غير محتسبة بعد» empty state naming who is pending. Side responses list shows «ردّ في …» lines. | features/interviews/InterviewEvaluationPage.tsx; features/interviews/components/InterviewResultPanel.tsx; features/interviews/components/InterviewResultPanel.module.css; features/interviews/components/CommitteeResponseList.tsx |
| SR-Int-Result-v2 | Result card: one tile per service (average/100, «احتُسبت N تقييمات», pass/fail tag line). Decision card: the design shows two whole-request buttons. **Owner decision #2.** Plan only the card and tile styling. | features/interviews/components/InterviewResultPanel.tsx; features/interviews/components/InterviewResultPanel.module.css; features/interviews/components/PostInterviewDecisionPanel.tsx; features/interviews/components/PostInterviewDecisionPanel.module.css |
| SR-Int-NoPass-v2 | Warning alert «لا توجد خدمة ناجحة» inside the decision card (copy `noPassTitle` exists). Otherwise as Result. | features/interviews/components/PostInterviewDecisionPanel.tsx; features/interviews/components/PostInterviewDecisionPanel.module.css |
| SR-Int-Refer-v2 | The design has a dedicated «تأكيد التحويل إلى لجنة الاعتماد» Modal. The app has one combined `decisionDialog`. **Owner decision #2**; no change planned beyond styling the existing dialog. | features/interviews/components/PostInterviewDecisionPanel.tsx |
| SR-Int-Reject-v2 | The design has a «تأكيد الرفض المباشر» Modal with the reason select inside. The app picks the reason inline per service. **Owner decision #2.** | features/interviews/components/PostInterviewDecisionPanel.tsx |
| SR-Int-Forwarded-v2 | Recorded success banner «حُوّل الطلب إلى لجنة الاعتماد» with «· بواسطة … في …» and a primary link button at the top. Copy exists. | features/interviews/InterviewEvaluationPage.tsx; features/interviews/InterviewEvaluationPage.module.css |
| SR-Com-Form-v2 | [H] + [S] + [P]. Main column: «نتائج المراحل السابقة» card first (per-service rows: screening and interview score, exempted tag + reason), then the formation card. Side column: bank-data card. Formation restyle lives in the shared `SequenceFormation`. | features/committee/CommitteeDecisionPage.tsx; features/committee/CommitteeDecisionPage.module.css; features/committee/components/CombinedResultsPanel.tsx; features/committee/components/CombinedResultsPanel.module.css; features/committee/components/BankDataGateCard.tsx; features/committee/components/BankDataGateCard.module.css |
| SR-Com-FormErrors-v2 | Error summary «أكمل ما يلي قبل بدء التسلسل» at the top of the formation card. It lives in the shared `SequenceFormation`, so there is no module edit. Copy exists in `committeeFormationCopy.ts`. | (shared only) |
| SR-Com-Vote-v2 | Sequence card: numbered rows (name, «· أنت», mandatory/optional xs tag, date, state tag). Side «قرارك» card: note textarea, then full-width primary «موافقة», secondary «طلب تعديل» and destructive-outline «رفض» on one row. | features/committee/components/ApprovalSequenceTimeline.tsx; features/committee/components/ApprovalSequenceTimeline.module.css; features/committee/components/MemberDecisionPanel.tsx; features/committee/components/MemberDecisionPanel.module.css; features/committee/CommitteeDecisionPage.tsx |
| SR-Com-NotTurn-v2 | The side «قرارك» card shows a «ليس دورك حاليًا» empty state. Copy exists. | features/committee/CommitteeDecisionPage.tsx; features/committee/CommitteeDecisionPage.module.css |
| SR-Com-Approve-v2 | [D] Approve Modal (last-mandatory copy exists). None beyond [D]. | features/committee/components/MemberDecisionPanel.tsx |
| SR-Com-Reject-v2 | [D] Reject Modal with the reason select. Matches today. | features/committee/components/MemberDecisionPanel.tsx |
| SR-Com-Changes-v2 | [D] Request-changes Modal with a mandatory note. The note is also shown under the member's row in the sequence. Check `ApprovalSequenceTimeline` already renders the note. | features/committee/components/MemberDecisionPanel.tsx; features/committee/components/ApprovalSequenceTimeline.tsx |
| SR-Com-Modification-v2 | The «طلب تعديل قائم» warning banner sits above the stepper/split with the resubmit button inside it. Copy exists. | features/committee/CommitteeDecisionPage.tsx; features/committee/CommitteeDecisionPage.module.css |
| SR-Com-Approved-v2 | Success banner «اعتُمد الطلب نهائيًا» at the top. The bank card in the side column shows the «بانتظار استكمال المتقدم» tag and a conditions note. | features/committee/CommitteeDecisionPage.tsx; features/committee/components/BankDataGateCard.tsx; features/committee/components/BankDataGateCard.module.css |
| SR-Com-BankReady-v2 | The bank card shows the «مكتملة» success tag, a both-conditions-met line and a primary «الانتقال إلى إعداد الاتفاقية». Copy exists. | features/committee/components/BankDataGateCard.tsx; features/committee/components/BankDataGateCard.module.css |
| SR-Com-Rejected-v2 | Error banner «رُفض الطلب نهائيًا» with the reason line. The rejecting member's row shows a «رفض» error tag. | features/committee/CommitteeDecisionPage.tsx; features/committee/components/ApprovalSequenceTimeline.tsx |
| SR-Agr-Gate-v2 | [H] with eyebrow «إعداد الاتفاقية», a success status tag and 2-item meta (رقم الطلب, الخدمات المعتمدة). The gate is a card with two condition rows (label + مكتمل/غير مكتمل tag). Visual only. | features/agreements/AgreementPreparationPage.tsx; features/agreements/components/AgreementGateCard.tsx; features/agreements/components/AgreementGateCard.module.css |
| SR-Agr-Data-v2 | [S]. A new «خطوات الإعداد» 3-step DS `Steps` card (owner decision #3; **new copy** for heading + 3 labels). The data card has the `v2-alert-box` info note, start/end dates in 2 columns, an upload box with a file row (destructive-ghost «إزالة الملف»), a version note and primary «حفظ البيانات ومتابعة». | features/agreements/AgreementPreparationPage.tsx; features/agreements/AgreementPreparationPage.module.css (new file); features/agreements/components/AgreementPreparationForm.tsx; features/agreements/components/AgreementPreparationForm.module.css; features/agreements/agreements.content.ts |
| SR-Agr-DataErrors-v2 | Error summary «أكمل الحقول المطلوبة» (copy exists) at the top of the data card. Inline end-before-start and missing-file errors. Visual only. | features/agreements/components/AgreementPreparationForm.tsx; features/agreements/components/AgreementPreparationForm.module.css |
| SR-Agr-Signers-v2 | Steps (step 2 current). The formation card is the shared `SequenceFormation` (e-signer flag per row); the module passes only the copy. | features/agreements/AgreementPreparationPage.tsx; features/agreements/agreementFormationCopy.ts |
| SR-Agr-Track-v2 | [P]. Main column: «مستند الاتفاقية» card (PDF file tile + «فتح ملف الاتفاقية (PDF)», 3 tiles start/end/services, SHA-256 mono, «كيف يُسجَّل التوقيع» note), then the sequence card. Side column: «إجراؤك» card (note, approve primary + changes secondary, no-reject note) and the send-status card with condition lines. | features/agreements/AgreementPreparationPage.tsx; features/agreements/AgreementPreparationPage.module.css (new); features/agreements/components/SigningSequenceTimeline.tsx; features/agreements/components/SigningSequenceTimeline.module.css; features/agreements/components/SigningDecisionPanel.tsx; features/agreements/components/SigningDecisionPanel.module.css; features/agreements/components/SendStatusCard.tsx; features/agreements/components/SendStatusCard.module.css |
| SR-Agr-Sign-v2 | [D] E-sign Modal with the full-name field. Copy exists. None beyond [D]. | features/agreements/components/SigningDecisionPanel.tsx |
| SR-Agr-Approve-v2 | [D] «تأكيد المراجعة والموافقة» Modal. None beyond [D]. | features/agreements/components/SigningDecisionPanel.tsx |
| SR-Agr-Modify-v2 | [D] «طلب تعديل على الاتفاقية» Modal with a mandatory note. None beyond [D]. | features/agreements/components/SigningDecisionPanel.tsx |
| SR-Agr-Modification-v2 | The «طلب تعديل قائم» warning banner with the resubmit button sits under the stepper, above the split. Copy exists. | features/agreements/AgreementPreparationPage.tsx; features/agreements/AgreementPreparationPage.module.css (new) |
| SR-Agr-Sent-v2 | Success banner «أُرسلت الاتفاقية إلى المتقدم» with the sent date at the top (today inside `SendStatusCard`). All sequence rows show «راجع ووافق». | features/agreements/components/SendStatusCard.tsx; features/agreements/components/SendStatusCard.module.css; features/agreements/AgreementPreparationPage.tsx |
| SR-Agr-Changes-v2 | The applicant's change request is a warning banner quoting the note, above the data card. The design omits the "cancelled prior sequences" list; keep it (behaviour), restyle only. | features/agreements/AgreementPreparationPage.tsx; features/agreements/components/AgreementPreparationForm.tsx |
| SR-Header-More-v2 | The «المزيد» menu becomes a 260px popover: a title row «المزيد» and an icon per item (المواد والمحتوى, المستحقات المالية, الأدوار والصلاحيات, الإشعارات والمهل). It is entirely shared header work. | (shared only) |
| SR-Header-Account-v2 | Account menu: a brand-gradient user band (avatar + name), all nav items with icons, and a separated danger «تسجيل الخروج». Entirely shared. | (shared only) |

### Needs owner decision
| Screen(s) | Design wants | Today | Safe visual part planned |
|---|---|---|---|
| SR-App, SR-Com-Vote/NotTurn, SR-Agr-Track (#1) | The action card (decision / vote / sign) in an end-side column beside the evidence, with the evidence first in reading and focus order. | Owner ruling in `ScreeningDetailPage.tsx`: the decision sits **above** the review material ("the action belongs at the top of a detail page"). Committee and agreement follow the same action-first order. | Restyle the cards and keep the action-first DOM order, stacked. Adopt the two-column split only if the owner accepts the evidence-first order. No CSS reordering, which would break focus order. |
| SR-Int-Result, SR-Int-Refer, SR-Int-Reject, SR-Int-NoShow (#2) | One whole-request decision with two buttons (تحويل / رفض مباشر), separate «تأكيد التحويل» and «تأكيد الرفض المباشر» dialogs, and the reason inside the reject dialog. | Per-service decision with the reason inline per service and one combined `decisionDialog`. | Result tiles, card header, NoPass alert, button styling, styling of the existing combined dialog. |
| SR-App-*, SR-Int-*, SR-Com-* (stage stepper) | «مراحل الطلب» 6-step stepper on every staff stage page. | No staff stepper. Staff DTOs carry no timeline. A client-side status→stage mapping would be new logic, which loses exempted/rejected states. | None until the API supplies a timeline. Then reuse `StatusTimeline` (shared). |
| SR-Agr-* (#3) | «خطوات الإعداد» 3-step stepper. | No stepper; the page changes shape with the server `stage` (the comment warns against a local step counter). | If approved: a DS `Steps` derived **only** from the server `stage` (preparation→1, formation→2, in-progress / modification-requested / sent→3), with new copy. It is not a local counter. |
| SR-Int-Evaluate, SR-Int-NotAttend (#4) | A 1–5 segmented button row per criterion with the scale legend above. | `Select` per criterion. | Add the scale legend and «X من 10» counter, and keep `Select`. Switch to an inline `RadioGroup` (same value) only if approved. The segmented look is a DS gap. |
| SR-Int-Reschedule, SR-App (slots), SR-Agr-Data/Changes (#5) | Date fields shown as date-picker buttons («الاثنين، 10 أغسطس 2026»). | Native `TextInput` date / datetime inputs. | Keep the inputs and restyle only the layout. A swap to DS `DatePicker` changes input behaviour and needs approval. |
| SR-Requests-* | Status tabs with a count per status. Only 7 statuses are shown (no agreement-pending / active / closed). | `Select` over all non-draft statuses. `InboxListDto` has no per-status counts. | Tabs bound to the same `filters.status` over **all** existing statuses, with no counts (counts need API data). The tab subset needs the owner. |
| SR-Home | (a) The filterable dashboard work queue (search + status) is replaced by a fixed «بانتظار إجرائك» list + «أحدث الطلبات». (b) A week-on-week delta on **every** KPI tile. (c) «روابط سريعة» to 7 pages. | (a) The queue has search/filter. (b) The delta only on the intake tile, a deliberate code comment. (c) No quick links (copy exists, unused). | Compose «بانتظار إجرائك» from the existing reschedules + declined offers. Keep the queue (restyled as «أحدث الطلبات»). Keep the delta on intake only. Show quick links only for the routes the role's header nav already exposes (same `hasRole` check). Otherwise drop them. |
| SR-Agr-Changes | No list of cancelled earlier sequences. | Renders cancelled prior sequences. | Keep it and restyle it. |

### Module file list (the only files this module may edit)
frontend/src/features/internal/InternalDashboardPage.tsx
frontend/src/features/internal/InternalDashboardPage.module.css
frontend/src/features/internal/ApplicationInboxPage.tsx
frontend/src/features/internal/ApplicationInboxPage.module.css
frontend/src/features/internal/internal.content.ts
frontend/src/features/internal/components/MetricTile.tsx
frontend/src/features/internal/components/MetricTile.module.css
frontend/src/features/internal/components/DashboardWorkQueue.tsx
frontend/src/features/internal/components/DashboardWorkQueue.module.css
frontend/src/features/internal/components/InterviewAgenda.tsx
frontend/src/features/internal/components/DeclinedOffers.tsx
frontend/src/features/internal/components/SlaPerformance.tsx
frontend/src/features/internal/components/SlaPerformance.module.css
frontend/src/features/internal/components/StageDistribution.tsx
frontend/src/features/internal/components/StageDistribution.module.css
frontend/src/features/internal/components/InboxList.tsx
frontend/src/features/internal/components/InboxList.module.css
frontend/src/features/applications/NominationsPage.tsx
frontend/src/features/applications/NominationsPage.module.css
frontend/src/features/screening/ScreeningDetailPage.tsx
frontend/src/features/screening/ScreeningDetailPage.module.css
frontend/src/features/screening/screening.content.ts (add keys only)
frontend/src/features/screening/components/ServiceScorePanel.tsx
frontend/src/features/screening/components/ServiceScorePanel.module.css
frontend/src/features/screening/components/QualitativeInsightPanel.tsx
frontend/src/features/screening/components/QualitativeInsightPanel.module.css
frontend/src/features/screening/components/ScreeningDecisionPanel.tsx
frontend/src/features/screening/components/ScreeningDecisionPanel.module.css
frontend/src/features/screening/components/RecordedDecision.tsx
frontend/src/features/screening/components/RecordedDecision.module.css
~~frontend/src/features/screening/components/ApplicationSectionsReview.tsx~~ — moved to Phase 2 (S12), do not edit
~~frontend/src/features/screening/components/ApplicationSectionsReview.module.css~~ — moved to Phase 2 (S12), do not edit
~~frontend/src/features/screening/components/ScreeningAttachments.tsx~~ — moved to Phase 2 (S12), do not edit
~~frontend/src/features/screening/components/ScreeningAttachments.module.css~~ — moved to Phase 2 (S12), do not edit
frontend/src/features/interviews/InterviewEvaluationPage.tsx
frontend/src/features/interviews/InterviewEvaluationPage.module.css
frontend/src/features/interviews/interviews.content.ts
frontend/src/features/interviews/components/CommitteeResponseList.tsx
frontend/src/features/interviews/components/CommitteeResponseList.module.css
frontend/src/features/interviews/components/InterviewEvaluationForm.tsx
frontend/src/features/interviews/components/InterviewEvaluationForm.module.css
frontend/src/features/interviews/components/InterviewResultPanel.tsx
frontend/src/features/interviews/components/InterviewResultPanel.module.css
frontend/src/features/interviews/components/PostInterviewDecisionPanel.tsx
frontend/src/features/interviews/components/PostInterviewDecisionPanel.module.css
frontend/src/features/interviews/components/RescheduleDialog.tsx
frontend/src/features/interviews/components/RescheduleDialog.module.css
frontend/src/features/interviews/components/InterviewSlotsField.tsx
frontend/src/features/interviews/components/InterviewSlotsField.module.css
frontend/src/features/committee/CommitteeDecisionPage.tsx
frontend/src/features/committee/CommitteeDecisionPage.module.css
frontend/src/features/committee/committee.content.ts
frontend/src/features/committee/committeeFormationCopy.ts
frontend/src/features/committee/components/ApprovalSequenceTimeline.tsx
frontend/src/features/committee/components/ApprovalSequenceTimeline.module.css
frontend/src/features/committee/components/BankDataGateCard.tsx
frontend/src/features/committee/components/BankDataGateCard.module.css
frontend/src/features/committee/components/CombinedResultsPanel.tsx
frontend/src/features/committee/components/CombinedResultsPanel.module.css
frontend/src/features/committee/components/MemberDecisionPanel.tsx
frontend/src/features/committee/components/MemberDecisionPanel.module.css
frontend/src/features/agreements/AgreementPreparationPage.tsx
frontend/src/features/agreements/AgreementPreparationPage.module.css (new file)
frontend/src/features/agreements/agreements.content.ts (add keys only)
frontend/src/features/agreements/agreementFormationCopy.ts
frontend/src/features/agreements/components/AgreementGateCard.tsx
frontend/src/features/agreements/components/AgreementGateCard.module.css
frontend/src/features/agreements/components/AgreementPreparationForm.tsx
frontend/src/features/agreements/components/AgreementPreparationForm.module.css
~~frontend/src/features/agreements/components/SigningSequenceTimeline.tsx~~ — moved to Phase 2 (S12), do not edit
~~frontend/src/features/agreements/components/SigningSequenceTimeline.module.css~~ — moved to Phase 2 (S12), do not edit
frontend/src/features/agreements/components/SigningDecisionPanel.tsx
frontend/src/features/agreements/components/SigningDecisionPanel.module.css
frontend/src/features/agreements/components/SendStatusCard.tsx
frontend/src/features/agreements/components/SendStatusCard.module.css
(plus the matching `*.test.tsx` beside each edited page, only where a test asserts markup that moved)

## 05 Staff: assignment and service requests

Pages: service-request queue (`ServiceRequestsPage`), service-request detail (`ServiceRequestDetailPage` + `ServiceRequestDecisionPanel` + `TrainerContextCard`), assignment-request list (`AssignmentRequestsPage`), new assignment request (`NewAssignmentRequestPage` + `FastPlanPicker`), matching workspace (`AssignmentMatchingPage` + `RequestDetailsPanel`), slot re-routing (`SlotReRoutingPage`).

Applies to every screen in this module:
- The page chrome (brand hero `v2-hero is-brand`, `v2-crumbs` breadcrumbs, `v2-card` panels, `v2-empty` states, `v2-table`, `v2-alert-box`/`v2-amblock`, `v2-btn`, `v2-input`, dialogs) comes from shared components. Those changes are listed under Shared changes. The module agent only changes composition, order, copy and icons inside the page.
- Colour map: `--pc-primary` #1b8354 → `--fads-ref-primary-600` / `--fads-sys-button-primary-bg-default`; `-700` #166a45 → `--fads-ref-primary-700`; hero bg #14573a → `--fads-ref-primary-800`; `--pc-primary-50/100` → `--fads-ref-primary-50/100`; selected row #f7fdf9 → `--fads-ref-primary-25`; success halo #ecfdf3 → `--fads-sys-tag-success-bg`; #fecdca → `--fads-sys-tag-error-border-light`; #fedf89 → `--fads-sys-tag-warning-border-light` (border only, see gaps). Text/border greys → existing `--fads-sys-color-text-*` / `--fads-sys-color-border-*`.
- **AssignmentMatchingPage.tsx changed after 2026-10-28** (`318735d` M58, `1659722` P-388/P-390). Keep all of the following. Manual-search *excluded* matches are rendered as selectable `Checkbox`es, disabled when `reasons` includes `schedule-conflict`. `remember([...ranked, ...excluded])` feeds the `known` name map. The `known` type is `{ name }`. The pool-decision rows show `member.overrideReasons` with `copy.overrideNote`. Keep the current P-388 copy (`manualDescription`, `excludedNote`, `manualExcludedNote`). The design's copy «تبقى المعايير الإقصائية سارية عند الإرسال» and «لا يمكن ترشيحهم لهذا الطلب» is out of date; see Needs owner decision.
- Tests listed in the file list may be touched only where they assert markup that moved, such as a heading level or a button's position. Never change what they assert about behaviour.

### Screens
| Design file | Change | Files to change |
|---|---|---|
| SRQ-List-v2 | Filters (search with icon, service, status) and the pending count move into the list card toolbar; the count becomes an end-aligned warning `Tag` (keep `role=status`). Add columns: ref link with icon, Avatar initials + name, service tag, dated cell with calendar icon, and a per-row «فتح الطلب» Button (primary while pending, secondary otherwise; `columns.open` exists). | frontend/src/features/serviceRequests/ServiceRequestsPage.tsx; frontend/src/features/serviceRequests/ServiceRequestsPage.module.css |
| SRQ-Filtered-v2 | Remove «مسح التصفية» from the control grid. Render it as a tertiary sm button at the end of the active-chips row (`ActiveFilterChips`, shared). The EmptyState keeps its `search-remove` icon and copy, with a secondary clear button (with icon). | frontend/src/features/serviceRequests/ServiceRequestsPage.tsx; frontend/src/features/serviceRequests/ServiceRequestsPage.module.css |
| SRQ-Error-v2 | ErrorState stays inside the card under the toolbar; copy matches. Visual change comes from shared ErrorState only. | frontend/src/features/serviceRequests/ServiceRequestsPage.tsx |
| SRQ-Detail-v2 | Hero (shared RecordHead): title + status Tag, then a meta row with icons (ref, trainer name, «الخدمة المطلوبة: …», date). Main column: the submitted-data card (icon header, fields as icon tiles) with «المرفقات» as an h3 sub-section inside it, then the trainer card. Side column: the decision card. Panels get header icons. | frontend/src/features/serviceRequests/ServiceRequestDetailPage.tsx; frontend/src/features/serviceRequests/ServiceRequestDetailPage.module.css |
| SRQ-Detail-v2 (trainer card) | Move «عرض الملف الكامل للمدرب» into the Panel header `actions` (secondary sm). Render the description as a help line with an info icon. Add a mini header: Avatar initials, name, classification. Turn the facts into ruled label/value rows. Show the rating as a star + number. Agreement as «ref · تنتهي بتاريخ …». | frontend/src/features/serviceRequests/components/TrainerContextCard.tsx; frontend/src/features/serviceRequests/components/TrainerContextCard.module.css |
| SRQ-Detail-v2 (decision) | Turn the info `Alert` direct-route note into a plain help paragraph. Stack approve (primary, `fullWidth`, check icon) and reject (danger outline, `fullWidth`, x icon). | frontend/src/features/serviceRequests/components/ServiceRequestDecisionPanel.tsx; frontend/src/features/serviceRequests/components/ServiceRequestDecisionPanel.module.css |
| SRQ-Detail-Empty-v2 | Make `submittedEmpty` and `attachmentsEmpty` inline muted lines with an icon, both inside the one merged card. | frontend/src/features/serviceRequests/ServiceRequestDetailPage.tsx; frontend/src/features/serviceRequests/ServiceRequestDetailPage.module.css |
| SRQ-Approve-v2 | Visual change comes from the shared Modal. Dialog content and order already match; the `noSignatureNote` becomes a neutral note. | frontend/src/features/serviceRequests/components/ServiceRequestDecisionPanel.tsx |
| SRQ-Approve-Errors-v2 | FileUploader format error already matches. The `addendum-missing` error at the top of the dialog is unreachable because confirm is disabled until an upload exists; see owner decision. | frontend/src/features/serviceRequests/components/ServiceRequestDecisionPanel.tsx |
| SRQ-Reject-v2 | Matches: Select, «سبب آخر» → `otherLabel` textarea, privacy note. Visual change comes from the shared Modal and Select only. | none (module) |
| SRQ-Reject-Errors-v2 | Matches (`reason-missing` as the Select `errorText`). | none (module) |
| SRQ-Approved-v2 | Move the success flash above the hero. The outcome stays in the «القرار الإداري» card: success tinted Alert (title `approvedTitle` + body), then a dl with «صاحب القرار» (new key), «الملحق المرفق» (icon link) and «ملاحظة داخلية» (new key; renders the existing `decision.note`, today unrendered). Footer note with icon: `blocked['already-decided']`. Keep `eh-decision-heading` focusable. | frontend/src/features/serviceRequests/ServiceRequestDetailPage.tsx; frontend/src/features/serviceRequests/ServiceRequestDetailPage.module.css; frontend/src/features/serviceRequests/serviceRequests.content.ts |
| SRQ-Rejected-v2 | Same card: error tinted Alert with `rejectedTitle`; dl with «صاحب القرار» and «سبب الرفض (داخلي)» (+ `reasonText`); footer note `already-decided`. The design drops the privacy-note Alert; keep it as a small muted note (F3/AC-7). | frontend/src/features/serviceRequests/ServiceRequestDetailPage.tsx; frontend/src/features/serviceRequests/ServiceRequestDetailPage.module.css |
| SRQ-NoAgreement-v2 | Alert tone warning → error, keeping the title. Buttons stack full-width: «تسجيل الرفض التلقائي» (danger) and «إدارة الاتفاقيات» (secondary). The trainer card's agreement row shows `agreementNone`, which already exists. | frontend/src/features/serviceRequests/components/ServiceRequestDecisionPanel.tsx; frontend/src/features/serviceRequests/components/ServiceRequestDecisionPanel.module.css |
| SRQ-NotAuthorized-v2 | Show the `blocked['not-authorized']` text in a neutral Alert box (lock or info icon), not as muted text, and hide the direct-route note in that branch. | frontend/src/features/serviceRequests/components/ServiceRequestDecisionPanel.tsx |
| SRQ-ActionFailed-v2 | Move the `errors.actionFailed` Alert from page level into the decision card, between the note and the buttons. This needs a new `actionFailed` (or `notice`) prop on the panel; the page state stays the same. | frontend/src/features/serviceRequests/ServiceRequestDetailPage.tsx; frontend/src/features/serviceRequests/components/ServiceRequestDecisionPanel.tsx |
| SRQ-NotFound-v2 | Show breadcrumbs (list only) above an EmptyState-style card with the search icon, `notFoundTitle`/`notFoundBody` and a primary «العودة إلى الطلبات». Today `PageLoadError` has no breadcrumbs; see Shared. | frontend/src/features/serviceRequests/ServiceRequestDetailPage.tsx |
| AS-Requests-v2 | The hero carries «إنشاء طلب إسناد» as an on-brand button with a plus icon. Table cells: ref with icon, service tag, programme (wrap), headcount bold + multi-request note as muted text with icon (not a Tag). Status `matching` maps to `information` (was `warning`). Date with calendar icon. Closed rows are muted. | frontend/src/features/assignments/AssignmentRequestsPage.tsx; frontend/src/features/assignments/AssignmentRequestsPage.module.css |
| AS-Empty-v2 | Hide the hero create action when the list is empty and loaded (the EmptyState carries it, with a plus icon). Copy matches. | frontend/src/features/assignments/AssignmentRequestsPage.tsx |
| AS-Error-v2 | Change comes from the shared ErrorState only; the copy (`errors.loadTitle`) already matches. | none (module) |
| AS-New-v2 | One form card with field groups. Group «الخيارات الرئيسية» gets a header with an icon and a 4-column grid. The card footer holds a secondary «طلبات الإسناد» link (`breadcrumbList`, to the list) and the primary «إرسال الطلب» with an arrow icon. The design shows the footer and «الفئة المطلوبة» before a type is chosen; see owner decision. | frontend/src/features/assignments/NewAssignmentRequestPage.tsx; frontend/src/features/assignments/NewAssignmentRequestPage.module.css |
| AS-New-Errors-v2 | Add a «أكمل الحقول المطلوبة» error summary above the card footer. It can be driven entirely by existing state: `issues` (set by `submit()` from `validateCentreRequest`) mapped through `copy.errors[code]`. Reuse `ApplicationErrorSummary` (import, as `SpeakerFormPage` does) and wrap each field in an `eh-field-assignment-<code>` id so links focus it. New copy: `form.errors.summaryTitle`. This exact screen (errors with no request type) is reachable only if the footer shows before a type is chosen (owner decision). | frontend/src/features/assignments/NewAssignmentRequestPage.tsx; frontend/src/features/assignments/NewAssignmentRequestPage.module.css; frontend/src/features/assignments/assignments.content.ts |
| AS-New-Program-v2 | Group «بيانات البرنامج التدريبي» gets a header with an icon. The FAST picker becomes a tinted box: header «البرنامج والخطة» with a link icon, «إلغاء الربط…» as tertiary sm in the header row, then a 2-column programme/plan grid. Then a 3-column field grid, the brochure upload, a 2-column domain/headcount grid, the nominee block (bordered: icon header, hint, count pill, add button), and the notes textarea. | frontend/src/features/assignments/NewAssignmentRequestPage.tsx; frontend/src/features/assignments/NewAssignmentRequestPage.module.css; frontend/src/features/assignments/FastPlanPicker.tsx |
| AS-New-FastClosed-v2 | Render the closed-plan message inside the FAST box, directly under its header. `FastPlanPicker`'s own `issue==='closed'` Alert moves up; the page-level `fastRefusal` Alert also renders right after the picker, not at the page bottom. Keep the tone as an Alert. | frontend/src/features/assignments/FastPlanPicker.tsx; frontend/src/features/assignments/NewAssignmentRequestPage.tsx |
| AS-New-Event-v2 | Same grouping; the event branch's fields already match (اسم الفعالية, بث مباشر, client optional). The uploaded brochure shows as a file row with a «إزالة» danger-ghost button; that comes from the shared FileUploader (gap). | frontend/src/features/assignments/NewAssignmentRequestPage.tsx |
| AS-New-Consultation-v2 | Consultation fields: topic and hours in a 2-column row, then a 3-column grid; label «المرفقات» required; nominee heading «إضافة استشاري محدد…» (exists). Layout only. | frontend/src/features/assignments/NewAssignmentRequestPage.tsx; frontend/src/features/assignments/NewAssignmentRequestPage.module.css |
| AS-New-Nominees-v2 | Nominee block: count pill (full state when `atNomineeLimit`), numbered slot rows (number badge, name, «المعرّف: id», danger-ghost remove), the refusal Alert inside the block, and the limit note with an icon. The design shows no per-slot Select; see owner decision. | frontend/src/features/assignments/NewAssignmentRequestPage.tsx; frontend/src/features/assignments/NewAssignmentRequestPage.module.css |
| AS-New-Success-v2 | Replace the PageHead + Panel + Alert with one centred result card: success halo icon, h1 `successTitle` (keep `eh-new-assignment-title`), bold `successBody(ref)` with `<bdi>`, `successNext`. Buttons: secondary `backToList`, then primary `createAnother` with a plus icon. | frontend/src/features/assignments/NewAssignmentRequestPage.tsx; frontend/src/features/assignments/NewAssignmentRequestPage.module.css |
| AS-Match-v2 | Brand hero: «المطابقة والترشيح» + request-status Tag (`content.statuses[request.status]`, info). Four cells with icons: ref, service, programme, `headcountValue`. Then a pool-rule strip with `poolSizeNote`. Request details become a collapsible card (DS `Accordion`, title with icon + preview chips: centre, type, date from, mode, city), with rows in a 3-column dl. While unbuilt, one «paths» card: «المرشحون المرتّبون» with the primary run button, plus the «البحث اليدوي» search. Run and send move out of the hero. | frontend/src/features/assignments/AssignmentMatchingPage.tsx; frontend/src/features/assignments/AssignmentMatchingPage.module.css; frontend/src/features/assignments/RequestDetailsPanel.tsx |
| AS-Match-Ranked-v2 | One ranked card (single column, replacing the 2-column workspace). Header: icon, title, `modelVersion` as a warning Tag, criteria legend. The manual-search tool sits in the card head. `tieBreakNote` gets an info icon. Rows: checkbox, rank number, Avatar + name + «classification · التقييم x» (fields exist), a 3×2 criterion grid (value + bar from `rawScore`), total score, and price + source + identity link; selected rows tinted. Excluded is its own card. A sticky bottom bar replaces the selection panel: `selectedCount`, pips, selected people, `sendNote`, send button. | frontend/src/features/assignments/AssignmentMatchingPage.tsx; frontend/src/features/assignments/AssignmentMatchingPage.module.css; frontend/src/features/assignments/assignments.content.ts |
| AS-Match-Full-v2 | Same bar with all pips on and send enabled (`selected.length === requiredPool`, unchanged). | frontend/src/features/assignments/AssignmentMatchingPage.tsx |
| AS-Pool-v2 | Show `poolSentTitle/Body` as a success block outside the decision card. Decision card: icon header, «N مرشحين» neutral Tag (new key), `decisionDescription` help line. Rows: rank badge (the chosen rank, or «—»), Avatar + name + «السعر: …» + identity link, keep `overrideReasons`, accept/reject as a segmented pair, rank Select when accepted. Then the `rankHint` note. Sticky bar: pips + «قررت x من y» (new key) + `submitDecision`. | frontend/src/features/assignments/AssignmentMatchingPage.tsx; frontend/src/features/assignments/AssignmentMatchingPage.module.css; frontend/src/features/assignments/assignments.content.ts |
| AS-Pool-Errors-v2 | Move the validation Alert from page level into the decision card, above the rows. List all `issues` (today only `issues[0]`). A row with no decision gets an error outline. | frontend/src/features/assignments/AssignmentMatchingPage.tsx; frontend/src/features/assignments/AssignmentMatchingPage.module.css |
| AS-Pool-Decided-v2 | «نتيجة المراجعة» card (icon header) as a grid of person tiles: Avatar, name, Tag. Tags: `goingForward` (success), `backups` (information), and the rejected members too, with `copy.reject` (error, uses the existing `member.decision`). Hero tag shows `nominated`. Keep `SlotTrackingPanel` below it (not in the design, but later behaviour). | frontend/src/features/assignments/AssignmentMatchingPage.tsx; frontend/src/features/assignments/AssignmentMatchingPage.module.css |
| AS-Pool-Rejected-v2 | Show `fullRejectionTitle/Body` as an error block with an icon. The design adds «إعادة المطابقة»; see owner decision. | frontend/src/features/assignments/AssignmentMatchingPage.tsx |
| AS-Match-Returned-v2 | Show `returnedTitle/Body` as a warning block placed between the hero and the details card (today info, after alerts). Then the unbuilt «paths» card. | frontend/src/features/assignments/AssignmentMatchingPage.tsx |
| AS-Match-NoAuth-v2 | Show `notAuthorized` as a neutral block with a lock icon (today an info Alert). | frontend/src/features/assignments/AssignmentMatchingPage.tsx |
| AS-Slot-v2 | Brand hero: `heading` + status Tag + 3 cells (ref, `slotLabel`, `cycleLabel`). The rule strip combines `matchHeading` — `matchNote` + `poolSizeNote`. The exhausted block is a warning block. Then a 3-card context grid: siblings (icon rows + tags), history (Avatar + name + «أُرسل العرض في …» split from `historyRow` + outcome Tag), cycles as a timeline (done/current dot) with `noLimitNote` as the card foot. Then a highlighted run card (icon, `matchHeading`, `matchNote`, primary run). | frontend/src/features/reRouting/SlotReRoutingPage.tsx; frontend/src/features/reRouting/SlotReRoutingPage.module.css; frontend/src/features/reRouting/reRouting.content.ts |
| AS-Slot-Ranked-v2 | Use the same ranked-row anatomy as AS-Match-Ranked: classification · rating, criterion grid, score, price + source + identity link (new keys `priceSource`, `identityCardLink` in reRouting content; the data exists). `returningCandidate` becomes an info xs Tag with an icon under the name. Sticky selection bar with send. | frontend/src/features/reRouting/SlotReRoutingPage.tsx; frontend/src/features/reRouting/SlotReRoutingPage.module.css; frontend/src/features/reRouting/reRouting.content.ts |
| AS-Slot-Awaiting-v2 | The context grid comes before the decision card. The decision card matches AS-Pool: count Tag, rows with price + identity link, segmented accept/reject, rank badge, sticky «قررت x من y» bar (new key). | frontend/src/features/reRouting/SlotReRoutingPage.tsx; frontend/src/features/reRouting/SlotReRoutingPage.module.css; frontend/src/features/reRouting/reRouting.content.ts |
| AS-Slot-Decided-v2 | Show `decidedTitle/Body` as a success block under the hero, then the context grid. No run card (already the case). | frontend/src/features/reRouting/SlotReRoutingPage.tsx |
| AS-Slot-Rejected-v2 | Show `fullRejectionTitle/Body` as an error block (today info) after the exhausted block, then context, then the run card. | frontend/src/features/reRouting/SlotReRoutingPage.tsx |
| AS-Slot-Stale-v2 | When `actionError.status === 409` (`staleState`), show a warning block above the exhausted block; other action errors stay as error. | frontend/src/features/reRouting/SlotReRoutingPage.tsx |
| AS-Slot-NoCycle-v2 | Breadcrumbs (list › request › slot) above an EmptyState-style card (search icon, `noCycleTitle/Body`, primary `backToRequest`). Needs breadcrumbs in `PageLoadError` (Shared). | frontend/src/features/reRouting/SlotReRoutingPage.tsx |

### Needs owner decision
| Screen(s) | Design wants | Today | Safe visual part planned |
|---|---|---|---|
| AS-Match-v2, AS-Match-Ranked-v2, AS-Match-Full-v2, AS-Match-Returned-v2 | Manual-search copy «تبقى المعايير الإقصائية سارية عند الإرسال»; excluded note «لا يمكن ترشيحهم لهذا الطلب» | P-388 (after 28 Oct): staff may pick excluded matches (except schedule conflicts); copy says so | Keep the current P-388 copy and checkboxes; restyle only |
| AS-Pool-v2, AS-Pool-Errors-v2, AS-Slot-Awaiting-v2 | Drag handle (⋮⋮) and rank order set by reordering rows | Rank chosen per accepted member with a `Select` | Rank badge shows the chosen rank; keep the Select; no drag |
| AS-Pool-Rejected-v2 | «إعادة المطابقة» button on the full-rejection block | No action; the body text tells staff to re-run. Re-routing is per slot, and the page has no single slot to link to (R-set lists "re-run matching" as missing) | Error block without the button |
| AS-Match-Ranked-v2, AS-Match-Full-v2 | Selection bar shows avatars only | `BUG-039`: selected people are named, each removable | Bar shows avatars **and** names with remove buttons |
| AS-New-v2, AS-New-Errors-v2 | Footer (back + «إرسال الطلب») and «الفئة المطلوبة» visible before a request type is chosen, so submitting with no type shows the error summary | Submit and details render only once `requestType` is set; «الفئة المطلوبة» shows only when there is more than one choice | Error summary from `issues` (works once a type is chosen); footer and service field stay conditional |
| AS-New-Program-v2 | «الفئة المطلوبة» shown read-only when it is implied by the type | Hidden when there is a single choice | Keep hidden |
| AS-New-Nominees-v2 | Named experts as a read-only numbered list (picker not shown) | Each slot is a Card holding a `Select` | Numbered slot rows that keep the Select; danger-ghost remove |
| SRQ-Approve-Errors-v2 | Confirm enabled with no file, showing `addendum-missing` at the dialog top | Confirm disabled until the upload succeeds | Keep disabled; the FileUploader format/size errors already match |
| SRQ-Detail-v2 (and every SRQ detail state) | «تنزيل» download button per submitted attachment | `SubmittedAttachmentDto` has no URL, so this is not a UI-only change | File row with icon, label and name; no button |

### Module file list (the only files this module may edit)
frontend/src/features/serviceRequests/ServiceRequestsPage.tsx
frontend/src/features/serviceRequests/ServiceRequestsPage.module.css
frontend/src/features/serviceRequests/ServiceRequestDetailPage.tsx
frontend/src/features/serviceRequests/ServiceRequestDetailPage.module.css
frontend/src/features/serviceRequests/components/ServiceRequestDecisionPanel.tsx
frontend/src/features/serviceRequests/components/ServiceRequestDecisionPanel.module.css
frontend/src/features/serviceRequests/components/TrainerContextCard.tsx
frontend/src/features/serviceRequests/components/TrainerContextCard.module.css
frontend/src/features/serviceRequests/serviceRequests.content.ts
frontend/src/features/serviceRequests/ServiceRequests.test.tsx
frontend/src/features/assignments/AssignmentRequestsPage.tsx
frontend/src/features/assignments/AssignmentRequestsPage.module.css
frontend/src/features/assignments/NewAssignmentRequestPage.tsx
frontend/src/features/assignments/NewAssignmentRequestPage.module.css
frontend/src/features/assignments/FastPlanPicker.tsx
frontend/src/features/assignments/AssignmentMatchingPage.tsx
frontend/src/features/assignments/AssignmentMatchingPage.module.css
frontend/src/features/assignments/RequestDetailsPanel.tsx
frontend/src/features/assignments/assignments.content.ts
frontend/src/features/assignments/Assignments.test.tsx
frontend/src/features/assignments/Matching.test.tsx
frontend/src/features/assignments/FastPlanPicker.test.tsx
frontend/src/features/reRouting/SlotReRoutingPage.tsx
frontend/src/features/reRouting/SlotReRoutingPage.module.css
frontend/src/features/reRouting/reRouting.content.ts
frontend/src/features/reRouting/ReRouting.test.tsx
frontend/src/features/reRouting/ReRouting.contract.test.tsx

New copy keys (Arabic and English): serviceRequests `decision.outcome.decidedByLabel` («صاحب القرار»), `decision.outcome.noteLabel` («ملاحظة داخلية»); assignments `form.errors.summaryTitle` («أكمل الحقول المطلوبة»), `matching.candidateCount(n)` («N مرشحين»), `matching.decidedCount(d,t)` («قررت d من t»), `matching.evaluationShort` («التقييم») for the classification · rating line (classification labels via `getTrainerClassificationLabels`, already used by serviceRequests); reRouting `priceSource(ref)`, `identityCardLink`, `candidateCount(n)`, `decidedCount(d,t)`, `evaluationShort`.

## 06 Staff: content, agreements, trainers

Findings that apply to every screen below:

- Each screen renders the page body entirely in `v2-*` markup. Only the shell/header and a few DS atoms (Button, Icon, Tag, Avatar) are our CSS modules. The restyle therefore happens almost entirely through the **shared** `PageHead`/`RecordHead`/`Panel`/`PageLoadError`/`ActiveFilterChips` (brand hero, icon-tile card headers, filter toolbar, empty/error card). Per-page work is composition, order and module CSS.
- The copy is already in our content files almost word for word (spot-checked about 70 strings; all of them were found). New copy is limited to the items named below.
- `--pc-*` → token map: primary `#1b8354`=`--fads-ref-primary-600`, `-700`=`--fads-ref-primary-700`, hero bg `#14573a`=`--fads-ref-primary-800`, `-50`/`-100`/`#b8eacb`=`--fads-ref-primary-50/100/200`, chain ok `#ecfdf3`/`#067647`=`--fads-sys-tag-success-bg/-border`, `#fecdca`=`--fads-sys-tag-error-border-light`, white on hero=`--fads-sys-color-text-on-primary`, hero dividers=`--fads-sys-divider-color-alpha-white`. The tokens that do not exist are recorded as gaps under Shared changes.

### Screens
| Design file | Change | Files to change |
|---|---|---|
| TRN-List-v2 | Section-tab strip (trainers/speakers/bios) replaces the two PageHead buttons. The count moves into a toolbar header «تصفية قاعدة المدربين». The name cell gets a classification (trainer) or title (speaker) subline. Services become tags, the score gets a star, and the idle note moves into the table footer. | frontend/src/features/trainerSearch/TrainerSearchPage.tsx; frontend/src/features/trainerSearch/TrainerSearchPage.module.css; frontend/src/features/trainerSearch/trainerSearch.content.ts |
| TRN-Filtered-v2 | Active-chip row as a full-width band under the filter grid (shared chips restyle). The EmptyState keeps its clear action. | frontend/src/features/trainerSearch/TrainerSearchPage.tsx; frontend/src/features/trainerSearch/TrainerSearchPage.module.css |
| TRN-Error-v2 | The ErrorState sits inside the results card under the toolbar (as today), with the error-tone icon tile. Restyle only. | frontend/src/features/trainerSearch/TrainerSearchPage.tsx |
| TRN-Profile-v2 | Brand hero: avatar, name, file-status + classification tags, stat tiles (score, years), «البطاقة التعريفية» button, and a 4-column meta strip (services, email, phone, city). Below it, stacked cards: bio, personal tiles + chip rows, application (collapsible), file-status row (select + reason + save in one row). See the owner decision on tabs. | frontend/src/features/trainerSearch/TrainerProfilePage.tsx; frontend/src/features/trainerSearch/TrainerProfilePage.module.css |
| TRN-Eng-v2 | «السجل مع الأكاديمية» card as a ruled list: year badge, name, role tag. Planned as a stacked section, not a tab. | frontend/src/features/trainerSearch/TrainerProfilePage.tsx; frontend/src/features/trainerSearch/TrainerProfilePage.module.css |
| TRN-Agr-v2 | Agreement card as 3 tiles (reference, status tag, term) plus the scope note as a footnote. Stacked, not a tab. | frontend/src/features/trainerSearch/TrainerProfilePage.tsx; frontend/src/features/trainerSearch/TrainerProfilePage.module.css |
| TRN-Ratings-v2 | Rating card: a big score with DS `Rating` and the last-sync line on one side, the per-programme score list on the other. Stacked, not a tab. | frontend/src/features/trainerSearch/TrainerProfilePage.tsx; frontend/src/features/trainerSearch/TrainerProfilePage.module.css |
| TRN-Docs-v2 | Attachments and bank data side by side (2-col grid). The bank card leads with an IBAN highlight block, and the other fields become tiles. The attachment rows with «معاينة» come from the shared `ScreeningAttachments`. | frontend/src/features/trainerSearch/TrainerProfilePage.tsx; frontend/src/features/trainerSearch/TrainerProfilePage.module.css |
| TRN-Idle-v2 | The idle note becomes an info alert directly under the hero, not small text inside RecordHead. | frontend/src/features/trainerSearch/TrainerProfilePage.tsx |
| TRN-Suspended-v2 | Covered by the TRN-Profile hero. The suspended tag is unchanged. | frontend/src/features/trainerSearch/TrainerProfilePage.tsx |
| TRN-Manual-v2 | «مضبوطة يدويًا» tag in the hero tag row. The saved alert sits inside the file-status card above the row. | frontend/src/features/trainerSearch/TrainerProfilePage.tsx; frontend/src/features/trainerSearch/TrainerProfilePage.module.css |
| TRN-StatusError-v2 | Same placement for the 409 conflict alert. The reason field stays a `Textarea` (the design shows a one-line input), and save stays aligned at the row end. | frontend/src/features/trainerSearch/TrainerProfilePage.tsx; frontend/src/features/trainerSearch/TrainerProfilePage.module.css |
| TRN-Card-v2 | The design shows a dialog with the obsolete «التصدير غير متاح» note. Plan: keep the inline panel and the working PDF export (P-387), and restyle the card body as a bordered "business card" (photo + name header, groups with green subheads). See the owner decision. | frontend/src/features/trainerSearch/components/IdentityCardPanel.tsx; frontend/src/features/trainerSearch/components/IdentityCardPanel.module.css |
| TRN-NotFound-v2 | Breadcrumb + a centred empty-state card with a back button (shared `PageLoadError` restyle). Copy already exists. | frontend/src/features/trainerSearch/TrainerProfilePage.tsx |
| TRN-Bios-v2 | Section-tab strip under the hero. All bios go in one card «النبذ بانتظار المراجعة» with a count tag. Each bio is a ruled 3-column row: avatar/name/date, source tag + new-bio box + dashed current-bio box, stacked approve/return buttons. | frontend/src/features/trainerSearch/BioReviewPage.tsx; frontend/src/features/trainerSearch/BioReviewPage.module.css; frontend/src/features/trainerSearch/bioReview.content.ts |
| TRN-Bio-Return-v2 | The design puts the reason in a dialog. Plan: restyle the existing inline textarea within the row. See the owner decision. | frontend/src/features/trainerSearch/BioReviewPage.tsx; frontend/src/features/trainerSearch/BioReviewPage.module.css |
| TRN-Bio-ReturnError-v2 | Inline `noteRequired` error on the restyled textarea. No logic change. | frontend/src/features/trainerSearch/BioReviewPage.tsx |
| TRN-Bio-Approved-v2 | Success feedback as a banner (icon tile + text) above the card. | frontend/src/features/trainerSearch/BioReviewPage.tsx; frontend/src/features/trainerSearch/BioReviewPage.module.css |
| TRN-Bio-Conflict-v2 | The 409 alert keeps its position above the card. Restyle only. | frontend/src/features/trainerSearch/BioReviewPage.tsx |
| TRN-Bios-Empty-v2 | EmptyState inside a card under the tab strip. | frontend/src/features/trainerSearch/BioReviewPage.tsx |
| TRN-Bios-Error-v2 | ErrorState inside a card under the tab strip. | frontend/src/features/trainerSearch/BioReviewPage.tsx |
| TRN-Speakers-v2 | Section-tab strip under the hero. The toolbar holds the search input plus the count («3 متحدثين», moved from PageHead summary). The name cell gets avatar + bold name. The footer holds the count and the DS `Pagination`. | frontend/src/features/speakers/SpeakersPage.tsx; frontend/src/features/speakers/SpeakersPage.module.css |
| TRN-Speakers-NoResults-v2 | The toolbar keeps the search. The EmptyState shows the «مسح البحث» action (already wired). Restyle only. | frontend/src/features/speakers/SpeakersPage.tsx |
| TRN-Speakers-Empty-v2 | The hero has no add button while the empty state shows its own add action (avoids the duplicate). | frontend/src/features/speakers/SpeakersPage.tsx |
| TRN-Speakers-Error-v2 | ErrorState in the card. The hero keeps the add button. | frontend/src/features/speakers/SpeakersPage.tsx |
| TRN-Speaker-v2 | Brand hero (avatar, name, «متحدث» tag, created/updated meta, edit button). Stacked cards: speaker-data tiles; a 2-col row of bio quote + contact; a participations "pending" dashed row instead of the EmptyState. | frontend/src/features/speakers/SpeakerDetailPage.tsx; frontend/src/features/speakers/SpeakerDetailPage.module.css |
| TRN-Speaker-Created-v2 | Created/updated success as a banner above the hero (after the breadcrumb). | frontend/src/features/speakers/SpeakerDetailPage.tsx; frontend/src/features/speakers/SpeakerDetailPage.module.css |
| TRN-Speaker-NotFound-v2 | Centred empty-state card with a back button (shared `PageLoadError`). | frontend/src/features/speakers/SpeakerDetailPage.tsx |
| TRN-Speaker-New-v2 | One form card holding 4 bordered groups with icon-tile headers (photo+title, Arabic names, English names, bio). Actions in the card footer. The email notice is an info alert under the hero. | frontend/src/features/speakers/SpeakerFormPage.tsx; frontend/src/features/speakers/SpeakerFormPage.module.css |
| TRN-Speaker-Errors-v2 | Error summary as an alert box with field links (shared `ApplicationErrorSummary` restyle) above the card. Inline field errors are unchanged. | frontend/src/features/speakers/SpeakerFormPage.tsx |
| TRN-Speaker-Duplicate-v2 | The duplicate warning (with «إضافة على أي حال») moves from beside the submit button to above the form card. Same handler. | frontend/src/features/speakers/SpeakerFormPage.tsx; frontend/src/features/speakers/SpeakerFormPage.module.css |
| TRN-Speaker-Edit-v2 | The photo group shows the current avatar + «الصورة الحالية» + remove in a file row. Restyle of the existing photo row. | frontend/src/features/speakers/SpeakerFormPage.tsx; frontend/src/features/speakers/SpeakerFormPage.module.css |
| TRN-Speaker-Unsaved-v2 | DS `Modal` with a centred warning icon «halo» and stacked actions. Body copy is unchanged. | frontend/src/features/speakers/SpeakerFormPage.tsx; frontend/src/features/speakers/SpeakerFormPage.module.css |
| AGR-List-v2 | The near-expiry count becomes an info alert under the hero (was PageHead summary). The reference cell gets a document icon tile and the trainer cell an avatar. The expiry cell shows date + days line + milestone chip. The template button stays in the hero. | frontend/src/features/agreementLifecycle/AgreementsPage.tsx; frontend/src/features/agreementLifecycle/AgreementsPage.module.css |
| AGR-Filtered-v2 | Active-chip band + EmptyState with clear (shared chips). | frontend/src/features/agreementLifecycle/AgreementsPage.tsx |
| AGR-Error-v2 | The hero and alert stay. The ErrorState sits in the card under the toolbar. | frontend/src/features/agreementLifecycle/AgreementsPage.tsx |
| AGR-Detail-v2 | Brand hero titled «الاتفاقية {ref}», with status tag, trainer/services meta and «عرض ملف الاتفاقية» in the hero actions. 2-col split: main column has details tiles (trainer, services, term, renewals), then signing, then history (that order). Actions in a sticky side card. | frontend/src/features/agreementLifecycle/AgreementDetailPage.tsx; frontend/src/features/agreementLifecycle/AgreementDetailPage.module.css; frontend/src/features/agreementLifecycle/agreementLifecycle.content.ts |
| AGR-Renew-v2 | DS Modal: the new end date in a highlight box, the term note as muted help text, then the optional note. | frontend/src/features/agreementLifecycle/components/AgreementActionsPanel.tsx; frontend/src/features/agreementLifecycle/components/AgreementActionsPanel.module.css |
| AGR-Renewed-v2 | The success message becomes a banner above the hero (was below RecordHead). | frontend/src/features/agreementLifecycle/AgreementDetailPage.tsx; frontend/src/features/agreementLifecycle/AgreementDetailPage.module.css |
| AGR-Suspend-v2 | Modal restyle (body + note). No change to the flow. | frontend/src/features/agreementLifecycle/components/AgreementActionsPanel.tsx |
| AGR-Suspended-v2 | Banner above the hero. The actions card shows reactivate + end (existing viewer flags). | frontend/src/features/agreementLifecycle/AgreementDetailPage.tsx |
| AGR-Reactivate-v2 | Modal restyle. | frontend/src/features/agreementLifecycle/components/AgreementActionsPanel.tsx |
| AGR-End-v2 | Modal: the warning alert box first, then the note, then the acknowledgement checkbox. Confirm stays disabled until checked (unchanged). | frontend/src/features/agreementLifecycle/components/AgreementActionsPanel.tsx; frontend/src/features/agreementLifecycle/components/AgreementActionsPanel.module.css |
| AGR-Ended-v2 | Banner above the hero. The actions card shows «لا تتوفّر إجراءات» as a small empty state (icon + text). | frontend/src/features/agreementLifecycle/AgreementDetailPage.tsx; frontend/src/features/agreementLifecycle/components/AgreementActionsPanel.tsx; frontend/src/features/agreementLifecycle/components/AgreementActionsPanel.module.css |
| AGR-Expired-v2 | Covered by the detail layout. Renew only (existing flags). | frontend/src/features/agreementLifecycle/AgreementDetailPage.tsx |
| AGR-NotStarted-v2 | Covered by the detail layout. Suspend + end only (existing flags). | frontend/src/features/agreementLifecycle/AgreementDetailPage.tsx |
| AGR-ActionFailed-v2 | The action-failed alert moves above the hero (after the breadcrumb). | frontend/src/features/agreementLifecycle/AgreementDetailPage.tsx |
| AGR-NotFound-v2 | Centred empty-state card with a back button (shared `PageLoadError`). | frontend/src/features/agreementLifecycle/AgreementDetailPage.tsx |
| AGR-Template-v2 | Brand hero. The linked-services card has an inline header: «الخدمات المرتبطة», last-modified (moved from PageHead summary) and service tags, followed by the info alert. Fixed text and merge fields sit side by side (2-col). Merge fields become a DS `Table` with inputs in cells. Back + save in a footer bar. | frontend/src/features/agreementLifecycle/AgreementTemplatePage.tsx; frontend/src/features/agreementLifecycle/AgreementTemplatePage.module.css |
| AGR-Template-Errors-v2 | Top error summary listing both issues with links (reuse `ApplicationErrorSummary`). The «يجب إدخال اسم لكل حقل دمج» text appears under each empty row's input, derived from the empty label. Validation is unchanged. | frontend/src/features/agreementLifecycle/AgreementTemplatePage.tsx; frontend/src/features/agreementLifecycle/AgreementTemplatePage.module.css |
| AGR-Template-Saved-v2 | The saved alert becomes a success banner between the services card and the editors. | frontend/src/features/agreementLifecycle/AgreementTemplatePage.tsx |
| CT-Queue-v2 | `noSlaNote` becomes a warning alert under the hero (was the card toolbar). Rows: file-type tile (PDF/DOCX from the file name extension), file name bold, «رفعه …», kind tag, «فتح» button. Keep the BUG-049 programme line. | frontend/src/features/submissions/SubmissionQueuePage.tsx; frontend/src/features/submissions/SubmissionReviewPage.module.css |
| CT-Queue-Empty-v2 | EmptyState inside the card under the alert. | frontend/src/features/submissions/SubmissionQueuePage.tsx |
| CT-Queue-Error-v2 | The error renders inside the card (ErrorState + retry) with the hero and alert kept. Today `PageLoadError` replaces the whole page. Same `phase==='error'` condition. | frontend/src/features/submissions/SubmissionQueuePage.tsx |
| CT-Review-v2 | Brand hero (title, kind + status tags, «رفعه»/«فُتح باب الرفع» meta). Split layout: main card «سجل المراجعة» (rounds) with the sync status bar at its foot; sticky side card «القرار» with two option-style buttons. The decision stays first in DOM. | frontend/src/features/submissions/SubmissionReviewPage.tsx; frontend/src/features/submissions/SubmissionReviewPage.module.css |
| CT-Changes-v2 | The note textarea + send/cancel go inside the side decision card. | frontend/src/features/submissions/SubmissionReviewPage.tsx; frontend/src/features/submissions/SubmissionReviewPage.module.css |
| CT-Changes-Error-v2 | The inline «الملاحظة مطلوبة» error is unchanged and sits in the side card. | frontend/src/features/submissions/SubmissionReviewPage.tsx |
| CT-Approved-v2 | Single-column stack (no side card once decided). Success banner above the rounds card. The sync bar shows «قيد المزامنة». | frontend/src/features/submissions/SubmissionReviewPage.tsx; frontend/src/features/submissions/SubmissionReviewPage.module.css |
| CT-Requested-v2 | Same stack with the info banner «أُرسلت الملاحظة». | frontend/src/features/submissions/SubmissionReviewPage.tsx |
| CT-Content-v2 | Content kind: no sync bar (existing `syncsToFast`). Round 2 above round 1 in a timeline, and the legacy no-file round note in muted text (shared `SubmissionRounds`). | frontend/src/features/submissions/SubmissionReviewPage.tsx |
| CT-Content-Approved-v2 | Banner «حُفظ المحتوى داخل المنصة». Single-column stack. | frontend/src/features/submissions/SubmissionReviewPage.tsx |
| CT-ActionFailed-v2 | The error alert box moves above the hero (after the breadcrumb). | frontend/src/features/submissions/SubmissionReviewPage.tsx |
| CT-NotFound-v2 | Centred empty-state card with a back button (shared `PageLoadError`). | frontend/src/features/submissions/SubmissionReviewPage.tsx |
| ENT-List-v2 | Toolbar: search + toggle «غير المكتملة الربط فقط» (DS `Switch` for the Checkbox, same handler) + count. Column order: trainer(avatar), programme, PO, agreement, status, amount, date, linkage. Linkage becomes a 3-step chain (ok/missing per step from `missingLinks`). | frontend/src/features/entitlements/InternalEntitlementsPage.tsx; frontend/src/features/entitlements/entitlements.content.ts |
| ENT-Unlinked-v2 | Same table with the filter on. The design's per-row "hidden from trainer" sub-row has no DS Table support. Plan: keep the page-level warning alert. | frontend/src/features/entitlements/InternalEntitlementsPage.tsx |
| ENT-Empty-v2 | EmptyState with «مسح البحث» inside the card (already wired). Restyle only. | frontend/src/features/entitlements/InternalEntitlementsPage.tsx |
| ENT-Error-v2 | ErrorState inside the card under the toolbar. Restyle only. | frontend/src/features/entitlements/InternalEntitlementsPage.tsx |

### Needs owner decision
| Screen(s) | Design wants | Today | Safe visual part planned |
|---|---|---|---|
| TRN-Profile, TRN-Eng, TRN-Agr, TRN-Ratings, TRN-Docs (+ Idle/Suspended/Manual/StatusError/Card) | Tab strip: overview / record / agreement / rating / documents, one panel visible at a time. | One untabbed screen on purpose (J-15 AC-1, comment in `TrainerProfilePage.tsx`). | New hero and card styling. All sections stay stacked in the design's tab order: overview (bio, personal, application, file status, identity card), then record, agreement, rating, documents+bank. No tab strip. |
| TRN-Card | Identity card in a dialog opened from the hero, with «تصدير البطاقة كملف PDF غير متاح حاليًا». | Inline panel. PDF export works since P-387, so the design copy is obsolete. | Keep the inline panel, the export button and the current copy. Restyle the card. ⚠️ The `.card` markup is also what `identityCardPdf.ts` captures, so check the exported PDF after the restyle. The hero «البطاقة التعريفية» button is either omitted or made an in-page anchor to the panel (owner's choice). |
| TRN-Bio-Return, TRN-Bio-ReturnError | Return reason in a dialog (with the trainer chip). | Inline Textarea in the bio row. | Restyle the inline textarea and buttons inside the row. No dialog. |
| TRN-List, TRN-Speakers (tab strip) | Count badge «3» (pending bios) on the bios tab, on every section page. | Pending-bio count is loaded only on BioReviewPage. The trainer and speaker pages have no such data. | Show the tab strip on all three pages. Show the count only on BioReviewPage (`items.length`), or omit it. Adding it elsewhere needs a new fetch (not UI-only). |
| ENT-List, ENT-Unlinked | No ERP source note (BR-0601) and no page-level hidden alert. Instead, a per-row full-width "hidden from trainer · missing: …" note. | Two page alerts; missing steps as tags in the linkage cell. | Keep both alerts. Linkage cell becomes the 3-step chain with the missing steps marked. No sub-row (DS Table gap). |
| CT-Queue, CT-Review | Rows and hero show only the file, uploader and kind. | Also show the programme/request line (`belongsTo`, BUG-049 fix, newer than the design). | Keep the BUG-049 line as a muted subline. |
| AGR-List | Days remaining/overdue shown on every row (e.g. suspended, not-started). | Day count only when there is an expiry milestone (F1). | Keep today's rule. Restyle the cell only. |
| TRN-Profile (file status) | One-line reason input inline with the select and save. | Multi-line `Textarea` (rows 3), required. | Keep the Textarea. Lay out select, reason and save in one responsive row. |

### Module file list (the only files this module may edit)
frontend/src/features/trainerSearch/TrainerSearchPage.tsx
frontend/src/features/trainerSearch/TrainerSearchPage.module.css
frontend/src/features/trainerSearch/TrainerProfilePage.tsx
frontend/src/features/trainerSearch/TrainerProfilePage.module.css
frontend/src/features/trainerSearch/components/IdentityCardPanel.tsx
frontend/src/features/trainerSearch/components/IdentityCardPanel.module.css
frontend/src/features/trainerSearch/BioReviewPage.tsx
frontend/src/features/trainerSearch/BioReviewPage.module.css
frontend/src/features/trainerSearch/trainerSearch.content.ts
frontend/src/features/trainerSearch/bioReview.content.ts
frontend/src/features/trainerSearch/TrainerSearch.test.tsx
frontend/src/features/trainerSearch/BioReviewPage.test.tsx
frontend/src/features/speakers/SpeakersPage.tsx
frontend/src/features/speakers/SpeakersPage.module.css
frontend/src/features/speakers/SpeakerDetailPage.tsx
frontend/src/features/speakers/SpeakerDetailPage.module.css
frontend/src/features/speakers/SpeakerFormPage.tsx
frontend/src/features/speakers/SpeakerFormPage.module.css
frontend/src/features/speakers/speakers.content.ts
frontend/src/features/speakers/Speakers.test.tsx
frontend/src/features/agreementLifecycle/AgreementsPage.tsx
frontend/src/features/agreementLifecycle/AgreementsPage.module.css
frontend/src/features/agreementLifecycle/AgreementDetailPage.tsx
frontend/src/features/agreementLifecycle/AgreementDetailPage.module.css
frontend/src/features/agreementLifecycle/AgreementTemplatePage.tsx
frontend/src/features/agreementLifecycle/AgreementTemplatePage.module.css
frontend/src/features/agreementLifecycle/components/AgreementActionsPanel.tsx
frontend/src/features/agreementLifecycle/components/AgreementActionsPanel.module.css
frontend/src/features/agreementLifecycle/agreementLifecycle.content.ts
frontend/src/features/agreementLifecycle/AgreementLifecycle.test.tsx
frontend/src/features/submissions/SubmissionQueuePage.tsx
frontend/src/features/submissions/SubmissionReviewPage.tsx
frontend/src/features/submissions/SubmissionReviewPage.module.css
frontend/src/features/submissions/Submissions.test.tsx
frontend/src/features/entitlements/InternalEntitlementsPage.tsx
frontend/src/features/entitlements/Entitlements.test.tsx

Notes for the implementation agent:
- `identityCardPdf.ts` is not to be edited. After any `IdentityCardPanel.module.css` change, re-run `identityCardPdf.test.ts` and export one PDF to check it by eye.
- `submissions.content.ts`, `entitlements.content.ts`, `EntitlementsPage.module.css` and `SubmissionRounds.*` are shared with module 03. They are listed under Shared, not here.
- In `Submissions.test.tsx` and `Entitlements.test.tsx`, edit only the cases for the staff pages.

## 08 Admin and notifications

Common to every screen in this module (not repeated per row below):
- **Brand page hero** (`v2-hero is-brand is-page`) replaces `PageHead`'s plain head: title + lead on a `--fads-ref-primary-800` panel, radius lg, white title, lead in `--fads-ref-primary-100`. Shared change: `PageHead` variant (see Shared).
- **Area tabs come after the hero** (today `AccessAreaNav`/`NotificationsAreaNav` sit above `PageHead`): move the nav below the head; restyle as a pill segmented strip (card bg, `--fads-sys-color-border-default`, radius lg, padding 4–6; current link = `--fads-ref-primary-600` fill, white text, `aria-current` kept). CSS lives in `AccessPage.module.css` / `NotificationsPage.module.css` `.areaNav`.
- **Explanatory notes become an icon-note grid** (`v2-admnotes`, 1/2/3 columns, each a bordered white tile with a 34px icon tile; "needs verification" note = warning tint `--fads-sys-alert-bg-tinted-warning` + `--fads-ref-warning-*` border). Today they are muted `Typography` lines inside the Panel toolbar → move above the card. Built from DS `Icon` + module CSS (or the shared `NoteList` proposed below).
- **Load errors keep the page chrome**: design shows hero + tabs + a card holding the error (`v2-empty is-error`: icon, «تعذّر تحميل البيانات», body, primary «إعادة المحاولة»). Today the pages return a bare `PageLoadError`. Plan: error branch renders `WorkspacePage` → `PageHead` → AreaNav → `Panel` with DS `ErrorState` (same `describeLoadFailure` result, same 403 no-retry rule). See Shared for the preferred `PageLoadError` variant.
- Warning draft banner (`v2-banner2 is-warn`) = existing DS `Alert tone="warning"` — keep; its 48px icon tile / 16px radius is a DS Alert look the DS does not have (design-system gap, no local override).

### Screens
| Design file | Change | Files to change |
|---|---|---|
| ADM-Perm-v2 | Hero; tabs below; 3 notes as icon tiles above card (labels note = warn tile, drop ⚠️ glyph from copy); card = toolbar (capability Select + search, grey band) → grid → footer legend (granted-count tag success + 3 scope definitions, new copy). Row: bold name + warning xs Tag «المسمى يحتاج مطابقة» (replaces ⚠️); role headers centred; granted cell tinted primary-50, scope Select compact under checkbox. Capability Tag in row only while searching. Audit = Panel with icon, timeline dots. | frontend/src/features/access/PermissionMatrixPage.tsx; frontend/src/features/access/AccessAreaNav.tsx; frontend/src/features/access/AccessPage.module.css; frontend/src/features/access/access.content.ts |
| ADM-Perm-Search-v2 | As Perm-v2; capability Select disabled with `searchScopeNote` as helper (already); rows from several capabilities show the capability Tag. | same as ADM-Perm-v2 |
| ADM-Perm-Empty-v2 | Empty search result: centred icon + bold «لا توجد صلاحيات مطابقة للبحث.» inside the card (today muted `Typography`) → DS `EmptyState` with `search-remove` icon; legend footer still shown. | frontend/src/features/access/PermissionMatrixPage.tsx; frontend/src/features/access/AccessPage.module.css |
| ADM-Perm-Failed-v2 | `actionFailed` error Alert sits between draft banner and notes (order: hero, tabs, warn banner, error banner, notes, card). Today it follows the banner — only the notes move. | frontend/src/features/access/PermissionMatrixPage.tsx |
| ADM-Perm-Error-v2 | Load error inside page chrome (hero + tabs + card with ErrorState) instead of standalone `PageLoadError`. | frontend/src/features/access/PermissionMatrixPage.tsx |
| ADM-Users-v2 | Safe part (see owner decision on master-detail): hero; tabs; per-user block restyled — avatar + name/email head, held roles as list rows (icon tile, role name, «· مقيَّد بـ…», «أسنده … في …» small, revoke button at end), assign sub-block with heading «إسناد دور» + icon; FAST data as a separate side-style card section with icon header and a `dl` key/value grid (employee shown as «منسوب للأكاديمية: نعم», new copy `fastYes`); synced line with clock icon. Audit = Panel with icon + timeline dots. | frontend/src/features/access/UserRoleAssignmentPage.tsx; frontend/src/features/access/AccessAreaNav.tsx; frontend/src/features/access/AccessPage.module.css; frontend/src/features/access/access.content.ts |
| ADM-Users-Assign-v2 | Centre Select appears with coordinator (exists); required asterisk + `centreHint` under it; Select + Assign button on one row. | frontend/src/features/access/UserRoleAssignmentPage.tsx; frontend/src/features/access/AccessPage.module.css |
| ADM-Users-ScopeError-v2 | Adds an error Alert (inline, tinted) at the top of the assign block repeating `errors.scopeRequired`, plus the existing field error. Wired to existing `issues[userId]`. | frontend/src/features/access/UserRoleAssignmentPage.tsx |
| ADM-Users-Already-v2 | Same pattern: `errors.alreadyAssigned` shown as an error Alert at top of assign block (today only the Select's `errorText`). Keep field error too. | frontend/src/features/access/UserRoleAssignmentPage.tsx |
| ADM-Users-NoRoles-v2 | `noRoles` shown as a muted line with a lock/info icon in the roles area; `fastNever` state unchanged in copy. | frontend/src/features/access/UserRoleAssignmentPage.tsx; frontend/src/features/access/AccessPage.module.css |
| ADM-Users-Empty-v2 | Search card with centred «لا يوجد مستخدمون مطابقون.» (existing EmptyState) — none beyond common hero/tabs. | frontend/src/features/access/UserRoleAssignmentPage.tsx |
| ADM-Users-Error-v2 | Load error inside page chrome. | frontend/src/features/access/UserRoleAssignmentPage.tsx |
| ADM-NMatrix-v2 | Hero; tabs; 2 notes (`bothChannelsNote`, `catalogueNote`) as icon tiles; capability Select moved to its own card with the routed-count Tag (info) beside it (today `PageHead` summary) — progress bar is a DS gap, omit. Each event = its own card (today ruled rows in one Panel): icon tile + name + status Tag (routed = success with icon; unrouted = neutral, today warning); body 2 columns: journey evidence box (label, audience text, source small) | config (template Select, audience fieldset with visible legend «الجمهور المستهدف», checkboxes in wrapping grid); footer: Switch then Save at end. Routed+active card gets primary border. Template option label adds status («— معتمد»). | frontend/src/features/notifications/NotificationMatrixPage.tsx; frontend/src/features/notifications/NotificationsAreaNav.tsx; frontend/src/features/notifications/NotificationsPage.module.css; frontend/src/features/notifications/notifications.content.ts |
| ADM-NMatrix-NoTemplates-v2 | `noTemplates` Alert tone info gets an action: link button «قوالب الرسائل» to `expertHubPaths.internalNotificationTemplates` (DS Alert `action` prop; existing route). | frontend/src/features/notifications/NotificationMatrixPage.tsx; frontend/src/features/notifications/notifications.content.ts |
| ADM-NMatrix-Errors-v2 | Audience fieldset gets an error border when `audience-required` (module CSS on the wrapper); template Select shows `templateNotApproved` (exists). Draft template visible in the list — see owner decision. | frontend/src/features/notifications/NotificationMatrixPage.tsx; frontend/src/features/notifications/NotificationsPage.module.css |
| ADM-NMatrix-Error-v2 | Load error inside page chrome. | frontend/src/features/notifications/NotificationMatrixPage.tsx |
| ADM-Templates-v2 | Hero with «قالب جديد» action in the hero (today `PageHead actions`); 2 notes as icon tiles above the list (today Panel toolbar); list rows: leading file tile «AR·EN» (IconTile + text), code (mono, bdi), subject, version line, status Tag, actions at end with short visible labels «تعديل»/«اعتماد» + `aria-label` carrying the code. | frontend/src/features/notifications/NotificationTemplatesPage.tsx; frontend/src/features/notifications/NotificationsPage.module.css; frontend/src/features/notifications/notifications.content.ts |
| ADM-Templates-Edit-v2 | Editor moves from a Panel above the list to a side column (list | editor split, stacks on narrow); edited row highlighted (`editing.id`). Editor: code field, then an «العربية» group (subject + body) and an «English» group (neutral Tag heading each) stacked — today AR/EN side-by-side pairs; placeholder help moved to a footer note under both groups; footer Save + Cancel. | frontend/src/features/notifications/NotificationTemplatesPage.tsx; frontend/src/features/notifications/NotificationsPage.module.css; frontend/src/features/notifications/notifications.content.ts |
| ADM-Templates-Errors-v2 | Field errors as today; `unknown-placeholder` shown under the Arabic body (already). Layout follows Edit. | frontend/src/features/notifications/NotificationTemplatesPage.tsx |
| ADM-Templates-ReadOnly-v2 | No hero action; `readOnlyNotice` Alert placed after notes, before list; rows without action column. Already conditional on `canManageTemplates`. | frontend/src/features/notifications/NotificationTemplatesPage.tsx |
| ADM-Templates-Empty-v2 | Empty card with icon, `empty` copy and a primary «قالب جديد» button inside the EmptyState (calls existing `openEditor(null)`, only when `canManageTemplates`); hero action hidden while empty. | frontend/src/features/notifications/NotificationTemplatesPage.tsx |
| ADM-SLA-v2 | Hero; tabs; `coverageNote` as a single warning icon-note (today `PageHead` summary); `centralNote` not in design — keep as second note. Console rows → DS `Table` (columns: المهلة, القدرة (name), المصدر (mono), المدة (value / record-derived note / warning Tag), التذكيرات («تذكيرات قبل: …» or muted none), عند انتهاء المهلة, action «تعديل» with aria-label). | frontend/src/features/notifications/SlaConsolePage.tsx; frontend/src/features/notifications/NotificationsAreaNav.tsx; frontend/src/features/notifications/NotificationsPage.module.css; frontend/src/features/notifications/notifications.content.ts |
| ADM-SLA-Edit-v2 | Editor leaves the row and becomes a side card (table | editor split) titled `editorHeading(name)`; duration + unit in a 2-column row, reminders field + help; footer Save/Cancel. Selected row highlighted (`editing`). | frontend/src/features/notifications/SlaConsolePage.tsx; frontend/src/features/notifications/NotificationsPage.module.css |
| ADM-SLA-Reminders-v2 | Same side editor, record-derived: `recordDerived` as help line, reminders field only (logic exists). | frontend/src/features/notifications/SlaConsolePage.tsx |
| ADM-SLA-Errors-v2 | Same side editor with field errors (`durationPositive`, `reminderWithinDuration`) — exist. | frontend/src/features/notifications/SlaConsolePage.tsx |
| ADM-Log-v2 | Hero; tabs; 2 notes as icon tiles; `noResendNote` not in design — keep as third note (owner may drop). Filter bar as grey band: search (grow), status, channel, from, to in one row. Table: failed row tinted error-50; failure reason small under the error Tag; channel shown with icon. | frontend/src/features/notifications/NotificationLogPage.tsx; frontend/src/features/notifications/NotificationsAreaNav.tsx; frontend/src/features/notifications/NotificationsPage.module.css; frontend/src/features/notifications/notifications.content.ts |
| ADM-Log-Filtered-v2 | Active-filter chips move out of the filters grid to their own row between filter band and table («التصفية النشطة:» + chips). | frontend/src/features/notifications/NotificationLogPage.tsx; frontend/src/features/notifications/NotificationsPage.module.css |
| ADM-Log-Empty-v2 | Empty: centred bold «لا توجد سجلات مطابقة.» in the card (existing EmptyState). None beyond common. | frontend/src/features/notifications/NotificationLogPage.tsx |
| ADM-Log-Error-v2 | Load error inside page chrome. | frontend/src/features/notifications/NotificationLogPage.tsx |
| ADM-Inbox-v2 | Shared page (`MyNotificationsPage`) — see Shared changes. Brand hero; one card holding ruled rows (today one `Card` per item); each row: icon tile, subject + «جديد» Tag inline, body, time; new rows tinted primary-25 with primary inline-start accent. | — (shared, see below) |
| ADM-Inbox-Empty-v2 | EmptyState inside a card under the hero. | — (shared) |
| ADM-Inbox-Loading-v2 | Skeleton inside the card under the hero (keep DS `Loading variant="skeleton"`; design's row-shaped skeleton is a DS gap). | — (shared) |
| ADM-Inbox-Error-v2 | ErrorState inside a card under the hero (already ErrorState, not PageLoadError). | — (shared) |

### Needs owner decision
| Screen(s) | Design wants | Today | Safe visual part planned |
|---|---|---|---|
| ADM-Perm-v2, -Search, -Failed, -Empty | Feature code `F-0101` shown (mono) on every row; capability picker reads «CAP-01 — …» | P-205 (owner ruling «remove any code from the BRD…») removed codes from the screen; codes stay searchable only | Everything else; no codes displayed, capability option keeps name |
| ADM-NMatrix-v2, -NoTemplates, -Errors | Event code chip `EV-0101` beside each event name | P-205 removed the event code chip | Card layout without the chip |
| ADM-SLA-v2, -Edit, -Reminders, -Errors | Capability column shows `CAP-02` codes | P-205 removed the capability code on the deadline console; shows the name | Table with capability *name* |
| ADM-SLA-v2 (+ states) | No «تعديل» on undefined-duration rows (can't set a duration where the journey gave none) | Every row editable; admin can define a duration (`BR-0705`) | Keep the edit button on every row |
| ADM-NMatrix-Errors | Draft template («TPL-NOMINEE-INVITE — مسوّدة») selectable, rejected on save | `BR-0701`: only approved templates are offered at all | Keep approved-only options; show the error styling for the existing `templateNotApproved` path |
| ADM-Users-v2, -Assign, -ScopeError, -Already, -NoRoles, -Empty | Master–detail: searchable user list (avatar, name, email, first-role Tag / «لا وصول») on one side; selected user's roles, assign form and FAST card on the other; role picked by radio group | Every user rendered as a full row with its own assign form and FAST panel; role picked by Select; no selection state | Restyle the existing per-user rows (identity head, role list rows, assign block, FAST kv card) in one column; keep Select |
| ADM-Log-v2, -Filtered | Event column shows code + event name («EV-0101 تأكيد استلام طلب الانضمام») | `NotificationLogDto` carries `eventCode` only — the name needs an API/data change, not UI | Show the code as today |
| ADM-Log-v2, -Filtered, -Empty | Date filters as DS DatePicker («Select a date») | Native date input on purpose (RUN-023, Riyadh calendar day) | Keep native date inputs, restyle the band only |
| ADM-Log-v2 | No `noResendNote` («no resend defined») | Info Alert stating §8.7 defines no resend | Keep it, as a third icon-note |
| ADM-Templates-v2, -Edit, -ReadOnly | List row shows one subject (Arabic) | Both AR and EN subjects shown side by side (`BR-0701` bilingual) | Keep both subjects under the code, AR·EN tile added |

### Module file list (the only files this module may edit)
frontend/src/features/access/PermissionMatrixPage.tsx
frontend/src/features/access/UserRoleAssignmentPage.tsx
frontend/src/features/access/AccessAreaNav.tsx
frontend/src/features/access/AccessPage.module.css
frontend/src/features/access/access.content.ts
frontend/src/features/access/Access.test.tsx
frontend/src/features/notifications/NotificationMatrixPage.tsx
frontend/src/features/notifications/NotificationTemplatesPage.tsx
frontend/src/features/notifications/SlaConsolePage.tsx
frontend/src/features/notifications/NotificationLogPage.tsx
frontend/src/features/notifications/NotificationsAreaNav.tsx
frontend/src/features/notifications/NotificationsPage.module.css
frontend/src/features/notifications/notifications.content.ts
frontend/src/features/notifications/Notifications.test.tsx

(Test files only for queries that break because markup moved — e.g. the granted/routed counts leaving the `PageHead` `role="status"` line. `MyNotificationsPage.*` is deliberately NOT here: it is shared with module 03.)
