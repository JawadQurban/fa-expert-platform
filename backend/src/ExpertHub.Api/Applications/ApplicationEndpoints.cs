using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;
using ExpertHub.Api.Agreements;
using ExpertHub.Api.Auth;
using ExpertHub.Api.Interviews;
using ExpertHub.Core.Domain;
using ExpertHub.Infrastructure.Meetings;
using ExpertHub.Infrastructure.Applications;
using ExpertHub.Infrastructure.Documents;
using ExpertHub.Infrastructure.Integration;
using ExpertHub.Infrastructure.Notifications;
using ExpertHub.Infrastructure.Screening;
using ExpertHub.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace ExpertHub.Api.Applications;

/*
 * CAP-01 — applications (BRD §8.1, J-01/J-03), behind the contract
 * `applicationsService.ts` already calls:
 *
 *   GET  v1/applications/schema                       (public — the guest fills first, J-01 §3B)
 *   GET  v1/applications/form-options/fast-programmes (signed in — BUG-004, P-386)
 *   GET  v1/me/applications?page=&pageSize=&search=&status=&service=
 *   POST v1/me/applications/draft/start
 *   POST v1/me/applications/draft
 *   POST v1/me/applications/draft/attachments/remove
 *   POST v1/me/applications/submit
 *   GET  v1/me/applications/{id}
 *   POST v1/me/applications/{id}/interview-slot        → 409 at this stage (BE-07's flow)
 *   POST v1/me/applications/{id}/interview-reschedule  → 409 at this stage (BE-07's flow)
 *   POST v1/me/applications/{id}/agreement-decision    → 409 at this stage (BE-08's flow)
 *   GET  v1/me/applications/{id}/services/context
 *   POST v1/me/applications/{id}/services
 *
 * The structural rules: a draft has NO reference and submit is the only place
 * one is issued (`BR-0107`); one un-decided application blocks a new one
 * (`BR-0101`, with the approved-trainer block routed to add-service instead);
 * completeness is enforced server-side against the SAME schema rows the form
 * renders (`BR-0105`); and submission raises `EV-0101` through CAP-07's
 * dispatcher in the same transaction — the capability emits and knows nothing
 * (`BR-0703`).
 *
 * ⚠️ `G26`/`G27` (file storage + antivirus) stay open: no upload endpoint
 * exists (the frontend's own HTTP provider 501s it), so a required-attachment
 * rule blocks live submission until they close — enforced honestly, not
 * waved through. The interview/agreement actions above 409 until BE-07/BE-08
 * build their flows; for every application THIS increment can produce, that
 * conflict is the correct answer, not a stub.
 */

/// <summary>The wire types — `application.types.ts` / `applicationForm.types.ts`.</summary>
internal sealed record ApplicationSummaryWire(
    string Id, string? Reference, IReadOnlyList<string> Services, string Status,
    string CreatedAt, string? SubmittedAt, string UpdatedAt);

internal sealed record MyApplicationsListWire(
    IReadOnlyList<ApplicationSummaryWire> Items, int TotalCount, int Page, int PageSize,
    int PageCount, bool CanCreateNew, string? ActiveApplicationId, int TotalApplications,
    IReadOnlyDictionary<string, int> StatusCounts,
    int AwaitingSlotSelection = 0);

/// <summary><c>EntryId</c> — the repeatable entry a per-entry rule's file
/// belongs to; null for an application-level file and for a historical one
/// (`P-394`). <c>Url</c> — the file's own download route, so the applicant can
/// open what they uploaded to check it (BUG-064). The upload answers with the
/// attachment id and the draft read with the application-attachment id, so
/// neither <c>Id</c> builds that route by itself.</summary>
internal sealed record DraftAttachmentWire(
    string Id, string RuleId, string FileName, long SizeBytes, string? EntryId = null,
    string? Url = null);

/// <summary>BUG-066 — a stored file in a format its slot no longer accepts:
/// the slot (<c>ruleCode</c> / <c>ruleCode::entryId</c>), the file, and what to
/// upload instead.</summary>
internal sealed record WrongFormatAttachmentWire(
    string RuleId, string FileName, IReadOnlyList<string> AcceptedFormats);

internal sealed record ApplicationDraftWire(
    string Id, IReadOnlyList<string> Services,
    IReadOnlyDictionary<string, JsonElement> Values,
    IReadOnlyList<DraftAttachmentWire> Attachments, string UpdatedAt,
    // The form version the draft was started on, so the page loads that one.
    string SchemaVersion,
    // The repeatable sections' entries, section code -> entries in order.
    // ABSENT for a draft written before repeatable groups existed, which the
    // page reads as exactly one entry built from `Values` (`BR-0103`).
    IReadOnlyDictionary<string, IReadOnlyList<DraftEntryWire>>? Entries = null);

internal sealed record StartOrResumeDraftWire(
    ApplicationDraftWire? Draft, bool Resumed, string? BlockReason, string? BlockedByApplicationId);

internal sealed record SaveDraftInputWire(
    IReadOnlyList<string>? Services, IReadOnlyDictionary<string, JsonElement>? Values,
    IReadOnlyDictionary<string, IReadOnlyList<DraftEntryWire>>? Entries = null);

/// <summary>One entry of a repeatable section. The array position IS the
/// entry index; <c>EntryId</c> is the client's stable handle for it, so an
/// entry survives a reorder or a removal above it.</summary>
internal sealed record DraftEntryWire(
    string? EntryId, IReadOnlyDictionary<string, JsonElement>? Values);

internal sealed record RemoveAttachmentInputWire(string? AttachmentId);

internal sealed record SelectSlotInputWire(string? SlotId);

internal sealed record ApplicantRescheduleInputWire(string? Note);

internal sealed record SubmitApplicationWire(string ApplicationId, string Reference, string SubmittedAt);

internal sealed record TimelineStageWire(string Id, string State);

internal sealed record PerServiceOutcomeWire(string Service, string Outcome);

internal sealed record DetailAttachmentWire(
    string Id, string Name, string Kind,
    // The document the applicant uploaded, so their own copy is openable —
    // QA found three files listed under one label with no way to tell them
    // apart and no link (`D-09`).
    ServiceRequests.LocalizedTextWire? Label, string? Url);

internal sealed record BankBlockWire(
    string State, IReadOnlyDictionary<string, string>? Fields,
    string? RequestedAt, string? CompletedAt,
    // What the Academy already holds — offered so the applicant checks rather
    // than retypes. Deliberately NOT `Fields`: that key means "what they
    // confirmed", and the two must never be confused (`P-229`).
    IReadOnlyDictionary<string, string>? Suggested);

internal sealed record ApplicationDetailWire(
    string Id, string? Reference, IReadOnlyList<string> Services, string Status,
    string CreatedAt, string? SubmittedAt, string UpdatedAt,
    IReadOnlyList<TimelineStageWire> Timeline,
    IReadOnlyList<PerServiceOutcomeWire> PerServiceOutcomes,
    string? RejectionReason,
    IReadOnlyList<DetailAttachmentWire> Attachments,
    string Action,
    /*
     * The answers the applicant actually submitted, against the form version
     * they submitted them on. The page had never shown one: the detail wire
     * carried status, timeline and attachments and nothing the person typed.
     * `Entries` is absent for a version with no repeatable sections, exactly
     * as on the draft.
     */
    object FormSchema,
    IReadOnlyDictionary<string, JsonElement> Values,
    IReadOnlyDictionary<string, IReadOnlyList<DraftEntryWire>>? Entries,
    // J-09/F6 — the section that opens after final approval. Null before the
    // applicant is asked, so no bank form can render over a stage that has
    // not reached it.
    object? BankData,
    // BE-07/BE-08 territory — null/none/not-ready is this stage's truth.
    object? Interview,
    string AgreementState,
    object? Agreement,
    string Sync);

internal sealed record AddServiceContextWire(
    string ApplicationId, string Reference, IReadOnlyList<string> CurrentServices,
    bool FastAvailable, bool Eligible);

/// <remarks><c>AttachmentId</c> — optional: a file the trainer already stored,
/// which staff can then download from the request (P-395). It must be the
/// trainer's own upload; a name-only entry stays a name.</remarks>
internal sealed record AddServiceAttachmentInputWire(
    string? RuleId, string? FileName, long SizeBytes, string? AttachmentId = null);

internal sealed record AddServiceRequestInputWire(
    string? Service,
    IReadOnlyDictionary<string, JsonElement>? Values,
    IReadOnlyList<AddServiceAttachmentInputWire>? Attachments);

/// <remarks><c>Status</c> / <c>RejectionReason</c> — RB-03: a request made with
/// no active agreement is rejected on submission, and the trainer is told why
/// (renew the agreement first).</remarks>
/// <remarks><c>Reference</c> — the request's own number (`EH-ASR-…`), the one
/// the trainer tracks it by (BUG-019); the id is for links only.</remarks>
internal sealed record AddServiceRequestWire(
    string RequestId, string SubmittedAt,
    string Status = ServiceRequestStatuses.Pending, string? RejectionReason = null,
    string? Reference = null);

/// <summary>The CAP-01 trainer surface.</summary>
public static class ApplicationEndpoints
{
    public static RouteGroupBuilder MapApplicationEndpoints(this RouteGroupBuilder v1)
    {
        /*
         * The schema is form CONFIGURATION, not personal data, and J-01 §3B
         * lets a guest read the form before any sign-in — so this one route
         * is anonymous, exactly as the public New Application page needs.
         */
        // `?version=` serves a superseded version too: a draft keeps the
        // version it was started on (`BR-0103`), so its form must still load.
        v1.MapGet("/applications/schema", async (
            string? version, ExpertHubDbContext db, CancellationToken ct) =>
            version is not null && !await db.FormSchemas.AnyAsync(s => s.SchemaVersion == version, ct)
                ? Results.Problem(statusCode: 404, detail: "Unknown form schema version.")
                : Results.Ok(await BuildSchemaWireAsync(db, ct, version))).WithName("ApplicationSchema");

        /*
         * BUG-004 (`P-386`) — options the form fetches when it renders: the
         * Academy's PUBLISHED programmes. Any signed-in person may read them
         * (an applicant, a trainer editing their profile, staff filling a
         * nomination); a guest reading the form sees «أخرى» only. Never an
         * error: FAST off or failing answers `available: false`.
         */
        v1.MapGet("/applications/form-options/fast-programmes", async (
            FastProgrammeOptions programmes, CancellationToken ct) =>
            Results.Ok(await programmes.GetAsync(ct)))
            .WithName("ApplicationFormProgrammes")
            .RequireAuthorization();

        var me = v1.MapGroup("/me/applications").RequireAuthorization();

        /*
         * What the Academy already knows about the person filling the form
         * (owner ruling, 2026-09-09).
         *
         * ⚠️ Deliberately NOT part of `/applications/schema`. That route is
         * anonymous, because `J-01` §3B lets a guest read the form before
         * signing in — and personal data must never ride on an anonymous
         * response. This one is authenticated and own-scope, so a person can
         * only ever be handed their own answers.
         */
        me.MapGet("/prefill", async (
            HttpContext http, ExpertHubDbContext db, CancellationToken ct) =>
        {
            var actor = await ActorResolution.ResolveActorAsync(http, db, ct);
            return Results.Ok(await ApplicationPrefill.ForUserAsync(db, actor.UserId, ct));
        }).WithName("ApplicationPrefill");

        me.MapGet("/", async (
            int page,
            int pageSize,
            string? search,
            string? status,
            string? service,
            HttpContext http,
            ExpertHubDbContext db,
            CancellationToken ct) =>
        {
            var actor = await ActorResolution.ResolveActorAsync(http, db, ct);
            await db.SaveChangesAsync(ct); // persist a first-contact JIT actor

            var mine = await db.Applications
                .Where(a => a.ApplicantUserId == actor.UserId)
                .OrderByDescending(a => a.CreatedAt)
                .ToListAsync(ct);
            var serviceRows = await db.ApplicationServices
                .Where(s => db.Applications.Any(
                    a => a.ApplicationId == s.ApplicationId && a.ApplicantUserId == actor.UserId))
                .ToListAsync(ct);
            var servicesByApp = serviceRows
                .GroupBy(s => s.ApplicationId)
                .ToDictionary(g => g.Key, g => (IReadOnlyList<string>)[.. g.Select(s => s.Service)]);

            var mineIds = mine.Select(a => a.ApplicationId).ToList();
            var committeeApproved = (await db.CommitteeSequences
                .Where(c => mineIds.Contains(c.ApplicationId)
                    && c.Status == CommitteeSequenceStatuses.Approved)
                .Select(c => c.ApplicationId)
                .ToListAsync(ct)).ToHashSet();
            // RUN-014 — the applicant sees, filters and counts the PRESENTED
            // status, the same one the detail page shows.
            string Shown(Application a) =>
                ApplicantStatus(a.Status, committeeApproved.Contains(a.ApplicationId));

            var filtered = mine.Where(a =>
                    (string.IsNullOrWhiteSpace(search)
                        || (a.Reference ?? string.Empty).Contains(search.Trim(), StringComparison.OrdinalIgnoreCase))
                    && (string.IsNullOrWhiteSpace(status) || Shown(a) == status)
                    && (string.IsNullOrWhiteSpace(service)
                        || (servicesByApp.TryGetValue(a.ApplicationId, out var s) && s.Contains(service))))
                .ToList();

            var safePageSize = Math.Clamp(pageSize, 1, 100);
            var pageCount = Math.Max(1, (int)Math.Ceiling(filtered.Count / (double)safePageSize));
            var safePage = Math.Clamp(page, 1, pageCount);
            var items = filtered
                .Skip((safePage - 1) * safePageSize)
                .Take(safePageSize)
                .Select(a => Summary(a, Shown(a), servicesByApp))
                .ToList();

            var undecided = mine.FirstOrDefault(a => ApplicationStatuses.Undecided.Contains(a.Status));
            var counts = ApplicationStatuses.All.ToDictionary(
                s => s,
                s => mine.Count(a => Shown(a) == s));

            return Results.Ok(new MyApplicationsListWire(
                items, filtered.Count, safePage, safePageSize, pageCount,
                CanCreateNew: undecided is null,
                ActiveApplicationId: undecided?.ApplicationId.ToString(),
                TotalApplications: mine.Count,
                StatusCounts: counts,
                // RUN-035 — a time waiting to be picked is an action the
                // applicant owes; the status alone cannot say so, since the
                // application is already «مقابلة مجدولة» before they pick.
                AwaitingSlotSelection: await db.Interviews.CountAsync(
                    i => i.Status == InterviewStatuses.AwaitingSelection
                        && i.RescheduleRequestedAt == null
                        && db.Applications.Any(a => a.ApplicationId == i.ApplicationId
                            && a.ApplicantUserId == actor.UserId
                            && ApplicationStatuses.Undecided.Contains(a.Status)),
                    ct)));
        }).WithName("MyApplications");

        me.MapPost("/draft/start", async (
            HttpContext http,
            ExpertHubDbContext db,
            CancellationToken ct) =>
        {
            var actor = await ActorResolution.ResolveActorAsync(http, db, ct);
            return await StartDraftAsync(db, actor.UserId, nominatedBy: null, ct);
        }).WithName("StartOrResumeDraft");

        me.MapPost("/draft", async (
            SaveDraftInputWire input,
            HttpContext http,
            ExpertHubDbContext db,
            CancellationToken ct) =>
        {
            var actor = await ActorResolution.ResolveActorAsync(http, db, ct);
            return await SaveDraftAsync(
                db, await FindDraftAsync(db, actor.UserId, ApplicationOrigins.SelfService, ct), input, ct);
        }).WithName("SaveDraft");

        /*
         * EH-TP-05 — the upload `BR-0106` describes. Multipart, because a file
         * is a file; everything else on this surface is JSON.
         *
         * The rule is re-validated HERE and not trusted from the browser: the
         * accepted formats, the size cap and the per-rule count all come from
         * `ATTACHMENT_RULE`, which is the same row the form renders from. A
         * client that skipped the input's `accept` attribute gets the same
         * answer as one that honoured it.
         *
         * ⚠️ `G26` (where documents live) and `G27` (antivirus) are open, so
         * both are PORTS with working defaults — the database stores the bytes
         * and the scan status records `not-scanned` rather than claiming a
         * file passed a check nobody ran. See `IDocumentStore`.
         */
        /*
         * Opening a file. An uploaded document is useless if the screener who
         * has to read the CV cannot open it, so the download ships with the
         * upload rather than waiting for `G26`.
         *
         * Who may open it: the person who uploaded it, or any internal user.
         * The internal surface is already role-gated at the route group level,
         * and an applicant's own attachment is theirs by ownership — the same
         * guarantee the rest of `/me/*` holds.
         */
        v1.MapGet("/attachments/{id}", async (
            string id,
            string? disposition,
            HttpContext http,
            ExpertHubDbContext db,
            IDocumentStore store,
            CancellationToken ct) =>
        {
            if (!Guid.TryParse(id, out var attachmentId))
            {
                return Results.NotFound();
            }
            var attachment = await db.Attachments
                .FirstOrDefaultAsync(a => a.AttachmentId == attachmentId, ct);
            if (attachment is null)
            {
                return Results.NotFound();
            }

            var actor = await ActorResolution.ResolveActorAsync(http, db, ct);
            // J-02 — staff upload a nominee's files, so the file is also the
            // applicant's when it sits on their own application.
            var isOwner = attachment.UploadedBy == actor.UserId
                || await db.ApplicationAttachments.AnyAsync(
                    aa => aa.AttachmentId == attachmentId
                        && db.Applications.Any(a => a.ApplicationId == aa.ApplicationId
                            && a.ApplicantUserId == actor.UserId),
                    ct);
            /*
             * ⚠️ The session's `internal` role, NOT `APP_USER.is_employee`.
             *
             * `is_employee` comes from the Academy's own record and decides who
             * is selectable for a committee; nothing in the product ever sets it
             * back to false. Reading it as permission meant every Academy
             * employee — and anyone whose Expert Hub role had been revoked —
             * could download any applicant's CV and ID document by id.
             */
            var isStaff = http.User.HasClaim(
                ExpertHubClaims.Role, ExpertHubClaims.InternalRole);
            // `P-333` — the trainer reads the agreement file staff uploaded for
            // them, once it has been sent to them (and afterwards, as a record).
            var isAgreementParty = !isOwner && !isStaff && await (
                from version in db.AgreementDocumentVersions
                join agreement in db.Agreements on version.AgreementId equals agreement.AgreementId
                where version.AttachmentId == attachmentId
                    && agreement.TrainerUserId == actor.UserId
                    && (agreement.SentToApplicantAt != null || agreement.ApplicantDecidedAt != null)
                select version).AnyAsync(ct);
            // `BUG-042` (J-18/F1/AC-3) — the trainer an assignment offer is
            // addressed to reads that request's prospectus («النشرة التعريفية»).
            // Only the file the request carries; only for their own offer.
            var isOfferRecipient = !isOwner && !isStaff && !isAgreementParty
                && await ExpertHub.Api.Assignments.EngagementEndpoints.IsOfferRecipientAsync(
                    db, actor.UserId, attachmentId, ct);
            if (!isOwner && !isStaff && !isAgreementParty && !isOfferRecipient)
            {
                // Not "not found": the file exists and is simply not theirs.
                return Results.Problem(statusCode: 403, title: "Forbidden",
                    detail: "This document belongs to another applicant.");
            }

            var content = await store.GetAsync(attachment.StorageRef, ct);
            if (content is null)
            {
                // The ref belongs to a store this deployment does not have —
                // say so rather than serving an empty file.
                return Results.Problem(statusCode: 404,
                    detail: "The stored file could not be read.");
            }
            // `BUG-042` — `?disposition=attachment` is the explicit «تنزيل»: a PDF
            // otherwise opens inline, and the trainer asked to save it too.
            return Documents.AttachmentUploads.Serve(http, attachment, content,
                forceDownload: string.Equals(disposition, "attachment", StringComparison.OrdinalIgnoreCase));
        }).RequireAuthorization().WithName("DownloadAttachment");

        me.MapPost("/draft/attachments", async (
            HttpRequest request,
            HttpContext http,
            ExpertHubDbContext db,
            IDocumentStore store,
            IUploadScanner scanner,
            CancellationToken ct) =>
        {
            var actor = await ActorResolution.ResolveActorAsync(http, db, ct);
            return await UploadDraftAttachmentAsync(
                request, db, store, scanner,
                await FindDraftAsync(db, actor.UserId, ApplicationOrigins.SelfService, ct),
                actor.UserId, ct);
        }).WithName("UploadDraftAttachment").DisableAntiforgery();

        me.MapPost("/draft/attachments/remove", async (
            RemoveAttachmentInputWire input,
            HttpContext http,
            ExpertHubDbContext db,
            CancellationToken ct) =>
        {
            var actor = await ActorResolution.ResolveActorAsync(http, db, ct);
            return await RemoveDraftAttachmentAsync(
                db, await FindDraftAsync(db, actor.UserId, ApplicationOrigins.SelfService, ct), input, ct);
        }).WithName("RemoveDraftAttachment");

        me.MapPost("/submit", async (
            SaveDraftInputWire input,
            HttpContext http,
            ExpertHubDbContext db,
            NotificationDispatcher dispatcher,
            IntegrationHub hub,
            CancellationToken ct) =>
        {
            var actor = await ActorResolution.ResolveActorAsync(http, db, ct);
            return await SubmitDraftAsync(
                db, dispatcher, hub,
                await FindDraftAsync(db, actor.UserId, ApplicationOrigins.SelfService, ct), input, ct);
        }).WithName("SubmitApplication");

        me.MapGet("/{id}", async (
            string id,
            HttpContext http,
            ExpertHubDbContext db,
            IConfiguration configuration,
            CancellationToken ct) =>
        {
            var (application, notFound) = await FindOwnedAsync(id, http, db, ct);
            if (application is null)
            {
                return notFound!;
            }
            return Results.Ok(await DetailWireAsync(
                db, application, ct, Interviews.InterviewMeeting.Length(configuration)));
        }).WithName("MyApplicationDetail");

        /*
         * J-06/F1 — the applicant confirms a proposed slot: the choice is made
         * in the portal, never in the email (F1/AC-2). Confirmation issues the
         * ticket (F2/AC-3), which then SURVIVES every reschedule (F4/AC-6).
         */
        me.MapPost("/{id}/interview-slot", async (
            string id,
            SelectSlotInputWire input,
            HttpContext http,
            ExpertHubDbContext db,
            NotificationDispatcher dispatcher,
            IMeetingProvider meetings,
            IConfiguration configuration,
            CancellationToken ct) =>
        {
            var (application, notFound) = await FindOwnedAsync(id, http, db, ct);
            if (application is null)
            {
                return notFound!;
            }
            var interview = await db.Interviews.FirstOrDefaultAsync(
                i => i.ApplicationId == application.ApplicationId, ct);
            // J-07/F3/AC-4 — a rejection can land while new slots are open
            // (after a full committee no-show); a decided interview takes no pick.
            if (interview is null || interview.Status != InterviewStatuses.AwaitingSelection
                || interview.DecisionKind is not null)
            {
                return Results.Problem(
                    statusCode: 409, detail: "The application has no interview to manage at this stage.");
            }
            if (!Guid.TryParse(input.SlotId, out var slotId)
                || !await db.InterviewSlots.AnyAsync(
                    s => s.SlotId == slotId && s.InterviewId == interview.InterviewId
                        && !s.IsSuperseded, ct))
            {
                return Results.Problem(statusCode: 400, detail: "Unknown slot.");
            }
            var now = DateTime.UtcNow;
            // BUG-052 — a proposal whose time has gone cannot be attended, so
            // it cannot be confirmed: that is how an interview in the past
            // came to be «scheduled».
            if (await db.InterviewSlots.AnyAsync(s => s.SlotId == slotId && s.StartsAt <= now, ct))
            {
                return Results.Problem(statusCode: 409, detail: "slot-passed");
            }
            interview.ConfirmedSlotId = slotId;
            interview.Status = InterviewStatuses.Scheduled;
            interview.RescheduleRequestedAt = null;
            interview.RescheduleNote = null;
            // F2/AC-3 — issued once; F4/AC-6 — never re-issued.
            if (interview.TicketNumber is null)
            {
                var issued = await db.Interviews.CountAsync(i => i.TicketNumber != null, ct);
                interview.TicketNumber = string.Create(
                    CultureInfo.InvariantCulture, $"INT-{now.Year}-{issued + 1:D4}");
            }
            application.Status = ApplicationStatuses.InterviewScheduled;
            application.UpdatedAt = now;

            /*
             * `J-06/F2` — the meeting, booked at the one moment the time is
             * real. Owner ruling, 2026-09-09: created on confirmation, with
             * everybody invited including the applicant.
             *
             * ⚠️ Best effort, always. The applicant has just chosen a time and
             * a committee is expecting them; a calendar system that did not
             * answer must not cost them that. When nothing is booked the link
             * stays null — exactly as it has been — and staff can paste one.
             */
            if (meetings.IsConfigured)
            {
                var slot = await db.InterviewSlots
                    .FirstOrDefaultAsync(s => s.SlotId == slotId, ct);
                if (slot is not null)
                {
                    var booking = await InterviewMeeting.ForAsync(
                        db, meetings, configuration, application, interview, slot, ct);
                    if (booking is not null)
                    {
                        interview.MeetingUrl = booking.JoinUrl;
                        interview.MeetingExternalId = booking.ExternalId;
                    }
                }
            }

            // J-06 user flow 5 — confirmation + meeting invitation, together.
            // P-372 E-015 — with the time and the meeting link when one was booked.
            var confirmed = await db.InterviewSlots.AsNoTracking().FirstAsync(s => s.SlotId == slotId, ct);
            var interviewValues = new Dictionary<string, string>
            {
                ["referenceNumber"] = application.Reference ?? string.Empty,
                ["date"] = NotificationValues.Date(confirmed.StartsAt),
                ["time"] = NotificationValues.Time(confirmed.StartsAt),
            };
            if (!string.IsNullOrWhiteSpace(interview.MeetingUrl))
            {
                interviewValues["actionUrl"] = interview.MeetingUrl;
            }
            await dispatcher.RaiseAsync(
                "EV-0203",
                new NotificationEventContext(
                    SourceEntityId: application.ApplicationId,
                    RecordSubjectUserId: application.ApplicantUserId),
                interviewValues,
                ct);
            await db.SaveChangesAsync(ct);
            return Results.Ok(await DetailWireAsync(
                db, application, ct, Interviews.InterviewMeeting.Length(configuration)));
        }).WithName("SelectInterviewSlot");

        /*
         * J-06/F4 — the applicant asks for a different time: before selecting
         * (AC-1) or after confirming (AC-2). No reason is required — the
         * journey asks for none, and requiring one would invent a rule.
         */
        me.MapPost("/{id}/interview-reschedule", async (
            string id,
            ApplicantRescheduleInputWire input,
            HttpContext http,
            ExpertHubDbContext db,
            NotificationDispatcher dispatcher,
            IConfiguration configuration,
            CancellationToken ct) =>
        {
            var (application, notFound) = await FindOwnedAsync(id, http, db, ct);
            if (application is null)
            {
                return notFound!;
            }
            var interview = await db.Interviews.FirstOrDefaultAsync(
                i => i.ApplicationId == application.ApplicationId, ct);
            if (interview is null || interview.Status == InterviewStatuses.Completed
                || interview.RescheduleRequestedAt is not null)
            {
                return Results.Problem(
                    statusCode: 409, detail: "The application has no interview to manage at this stage.");
            }
            // BUG-052 — a confirmed interview that is under way or over cannot
            // be moved by the applicant; a full no-show is staff's call
            // (J-07/F3). The same rule the panel's `canRequestReschedule` shows.
            var openSlots = await db.InterviewSlots
                .Where(s => s.InterviewId == interview.InterviewId && !s.IsSuperseded)
                .ToListAsync(ct);
            var phase = Interviews.InterviewEndpoints.ApplicantPhaseOf(
                interview, openSlots, Interviews.InterviewMeeting.Length(configuration), DateTime.UtcNow);
            if (interview.ConfirmedSlotId is not null
                && phase is Interviews.InterviewPhases.InProgress or Interviews.InterviewPhases.Ended)
            {
                return Results.Problem(statusCode: 409, detail: "interview-ended");
            }
            interview.RescheduleRequestedAt = DateTime.UtcNow;
            interview.RescheduleNote = string.IsNullOrWhiteSpace(input.Note) ? null : input.Note;
            application.UpdatedAt = DateTime.UtcNow;

            // P-372 E-016 — whoever did not initiate it: here, the decision-maker.
            await dispatcher.RaiseAsync(
                "EV-0208",
                new NotificationEventContext(
                    SourceEntityId: application.ApplicationId,
                    RecordSubjectUserId: application.ApplicantUserId,
                    ActingStaffUserId: await Interviews.InterviewEndpoints.ScreeningDeciderAsync(
                        db, application.ApplicationId, ct)),
                new Dictionary<string, string> { ["referenceNumber"] = application.Reference ?? string.Empty },
                ct);
            await db.SaveChangesAsync(ct);
            return Results.Ok(await DetailWireAsync(
                db, application, ct, Interviews.InterviewMeeting.Length(configuration)));
        }).WithName("RequestInterviewReschedule");

        // J-11/F1 — e-sign, reject, or request a modification: three
        // mutually exclusive answers to one question, so one endpoint.
        me.MapPost("/{id}/agreement-decision", async (
            string id,
            ApplicantDecisionInputWire input,
            HttpContext http,
            ExpertHubDbContext db,
            NotificationDispatcher dispatcher,
            IntegrationHub hub,
            CancellationToken ct) =>
        {
            var (application, notFound) = await FindOwnedAsync(id, http, db, ct);
            return application is null
                ? notFound!
                : await ApplicantAgreementEndpoints.DecideAsync(
                    application, input, http, db, dispatcher, hub, ct);
        }).WithName("DecideOnAgreement");

        me.MapGet("/{id}/services/context", async (
            string id,
            HttpContext http,
            ExpertHubDbContext db,
            CancellationToken ct) =>
        {
            var (application, notFound) = await FindOwnedAsync(id, http, db, ct);
            if (application is null)
            {
                return notFound!;
            }
            var current = await CurrentServicesAsync(db, application.ApplicationId, ct);
            return Results.Ok(new AddServiceContextWire(
                application.ApplicationId.ToString(),
                application.Reference ?? string.Empty,
                current,
                // P-134 — the accreditation layer (approved services) is
                // Expert-Hub-mastered, so "current services" is OUR record and
                // is always readable; the FAST-availability guard the contract
                // carries is for the day a FAST read joins this projection.
                FastAvailable: true,
                Eligible: application.Status is ApplicationStatuses.Approved or ApplicationStatuses.Active));
        }).WithName("AddServiceContext");

        me.MapPost("/{id}/services", async (
            string id,
            AddServiceRequestInputWire input,
            HttpContext http,
            ExpertHubDbContext db,
            NotificationDispatcher dispatcher,
            CancellationToken ct) =>
        {
            var (application, notFound) = await FindOwnedAsync(id, http, db, ct);
            if (application is null)
            {
                return notFound!;
            }
            if (application.Status is not (ApplicationStatuses.Approved or ApplicationStatuses.Active))
            {
                return Results.Problem(statusCode: 409, detail: "application-not-eligible");
            }
            var schema = await db.FormSchemas.SingleAsync(
                s => s.SchemaVersion == application.SchemaVersion, ct);
            var selectable = JsonSerializer.Deserialize<string[]>(schema.SelectableServices) ?? [];
            var current = await CurrentServicesAsync(db, application.ApplicationId, ct);
            if (input.Service is null || !selectable.Contains(input.Service))
            {
                return Results.Problem(statusCode: 400, detail: "Unknown or non-selectable service.");
            }
            if (current.Contains(input.Service))
            {
                // BR-0110 — a service already approved cannot be requested again.
                // Distinct codes, so the page never calls a PENDING request
                // «already approved» (BUG-022).
                return Results.Problem(statusCode: 409, detail: "service-already-approved");
            }
            if (await db.ServiceRequests.AnyAsync(
                r => r.TrainerUserId == application.ApplicantUserId
                    && r.RequestedService == input.Service
                    && r.Status == ServiceRequestStatuses.Pending, ct))
            {
                return Results.Problem(statusCode: 409, detail: "service-request-pending");
            }

            // P-395 — a referenced file must be one the trainer stored; staff
            // will open it from the request, so nobody else's file rides along.
            var referenced = (input.Attachments ?? [])
                .Where(a => a.AttachmentId is not null)
                .Select(a => Guid.TryParse(a.AttachmentId, out var fileId) ? fileId : Guid.Empty)
                .ToList();
            if (referenced.Count > 0)
            {
                var owned = await db.Attachments.CountAsync(
                    a => referenced.Contains(a.AttachmentId)
                        && a.UploadedBy == application.ApplicantUserId, ct);
                if (referenced.Contains(Guid.Empty) || owned != referenced.Distinct().Count())
                {
                    return Results.Problem(statusCode: 400, detail: "Unknown attachment.");
                }
            }

            var now = DateTime.UtcNow;
            var request = new ServiceRequest
            {
                ServiceRequestId = Guid.NewGuid(),
                ApplicationId = application.ApplicationId,
                TrainerUserId = application.ApplicantUserId,
                Reference = await NextRequestReferenceAsync(db, now, ct),
                RequestedService = input.Service,
                Status = ServiceRequestStatuses.Pending,
                DeltaValues = JsonSerializer.Serialize(
                    input.Values ?? new Dictionary<string, JsonElement>(),
                    ApplicationFormLogic.WireJson),
                DeltaAttachments = JsonSerializer.Serialize(
                    (input.Attachments ?? []).Where(a => a.RuleId is not null && a.FileName is not null),
                    ApplicationFormLogic.WireJson),
                SubmittedAt = now,
            };
            db.ServiceRequests.Add(request);
            // RB-03 — submitted with no active agreement: rejected at once, with
            // the dedicated reason. Recorded, not refused, so it is on file.
            if (!await ServiceRequests.ServiceRequestEndpoints.HasActiveAgreementAsync(
                    db, application.ApplicantUserId, ct))
            {
                await ServiceRequests.ServiceRequestEndpoints.AutoRejectAsync(dispatcher, request, now, ct);
            }
            else
            {
                // P-372 E-006 — a request awaiting review tells the reviewers.
                var trainer = await db.Users.AsNoTracking()
                    .FirstAsync(u => u.UserId == application.ApplicantUserId, ct);
                await dispatcher.RaiseAsync(
                    "EV-0105",
                    new NotificationEventContext(
                        SourceEntityId: request.ServiceRequestId,
                        RecordSubjectUserId: application.ApplicantUserId),
                    new Dictionary<string, string>
                    {
                        ["trainerName"] = trainer.FullNameAr,
                        ["serviceName"] = ApplicationServices.NameAr(request.RequestedService),
                        ["referenceNumber"] = request.Reference,
                    },
                    ct);
            }
            await db.SaveChangesAsync(ct);
            return Results.Ok(new AddServiceRequestWire(
                request.ServiceRequestId.ToString(), Iso(now), request.Status, request.RejectionReasonId,
                request.Reference));

        }).WithName("SubmitAddServiceRequest");

        return v1;
    }

    /* ── shared assembly ───────────────────────────────────────────────────── */

    /// <summary>The published schema, or the named <paramref name="version"/>.</summary>
    /// <summary>
    /// The draft of <paramref name="applicantUserId"/> from one origin: the
    /// applicant's own (`self_service`), or the one staff are filling for them
    /// (`internal_nomination`, J-02). Neither side edits the other's draft.
    /// </summary>
    internal static Task<Application?> FindDraftAsync(
        ExpertHubDbContext db, Guid applicantUserId, string origin, CancellationToken ct) =>
        db.Applications.FirstOrDefaultAsync(
            a => a.ApplicantUserId == applicantUserId
                && a.Status == ApplicationStatuses.Draft
                && a.Origin == origin,
            ct);

    /// <summary>
    /// Resume the applicant's draft, start a fresh one, or report the block.
    /// <paramref name="nominatedBy"/> set = J-02: a staff member filling the
    /// form for <paramref name="applicantUserId"/>.
    /// </summary>
    internal static async Task<IResult> StartDraftAsync(
        ExpertHubDbContext db, Guid applicantUserId, Guid? nominatedBy, CancellationToken ct)
    {
        var origin = nominatedBy is null
            ? ApplicationOrigins.SelfService
            : ApplicationOrigins.InternalNomination;

        // J-01/F3/AC-4 — an accredited trainer is sent to add-service, not
        // to a second full application. The accredited application is
        // returned so the page links straight to its add-service form.
        // ⚠️ Accredited HERE, not merely holding the role: a trainer the role
        // came to from FAST (`P-234`) has no application, profile or agreement
        // in Expert Hub, so add-service auto-rejects them (no active agreement)
        // and blocking the application left them nowhere to go.
        if (await ActorResolution.HoldsRoleAsync(db, applicantUserId, RoleCode.Trainer, ct))
        {
            var accredited = await db.Applications
                .Where(a => a.ApplicantUserId == applicantUserId
                    && (a.Status == ApplicationStatuses.Approved
                        || a.Status == ApplicationStatuses.Active))
                .OrderByDescending(a => a.UpdatedAt)
                .Select(a => (Guid?)a.ApplicationId)
                .FirstOrDefaultAsync(ct);
            if (accredited is not null)
            {
                await db.SaveChangesAsync(ct);
                return Results.Ok(new StartOrResumeDraftWire(
                    null, false, "approved-trainer", accredited.ToString()));
            }
        }

        var mine = await db.Applications
            .Where(a => a.ApplicantUserId == applicantUserId)
            .ToListAsync(ct);
        var draft = mine.FirstOrDefault(a => a.Status == ApplicationStatuses.Draft && a.Origin == origin);
        if (draft is not null)
        {
            await CarryDraftToCurrentAsync(db, draft, ct);
            await db.SaveChangesAsync(ct);
            return Results.Ok(new StartOrResumeDraftWire(
                await DraftWireAsync(db, draft, ct), Resumed: true, null, null));
        }

        // BR-0101 / J-01/F3/AC-3 — one un-decided application at a time,
        // whoever started it.
        var open = mine.FirstOrDefault(a => ApplicationStatuses.Undecided.Contains(a.Status));
        if (open is not null)
        {
            await db.SaveChangesAsync(ct);
            return Results.Ok(new StartOrResumeDraftWire(
                null, false, "open-application", open.ApplicationId.ToString()));
        }

        var now = DateTime.UtcNow;
        var created = new Application
        {
            ApplicationId = Guid.NewGuid(),
            ApplicantUserId = applicantUserId,
            SchemaVersion = FormSchemaVersions.Current,
            Status = ApplicationStatuses.Draft,
            Origin = origin,
            NominatedBy = nominatedBy,
            CreatedAt = now,
            UpdatedAt = now,
        };
        db.Applications.Add(created);
        await db.SaveChangesAsync(ct);
        return Results.Ok(new StartOrResumeDraftWire(
            await DraftWireAsync(db, created, ct), Resumed: false, null, null));
    }

    /// <summary>
    /// `P-381` — an unsubmitted draft is answered on the PUBLISHED form. A
    /// draft resumed on an older version is carried to
    /// <see cref="FormSchemaVersions.Current"/>: its answers are kept by field
    /// code, and an answer to a field the current form no longer has is
    /// dropped, because the form could neither show nor submit it.
    /// </summary>
    /// <remarks>
    /// UAT BUG-006/007/014/015 were re-tested on drafts started before the
    /// fix: a draft kept the version it was started on, so its applicant never
    /// saw «التخصص (أخرى)», the certificate «أخرى», or a single date rule the
    /// fix published. A submitted application is history and is never moved —
    /// only a draft, which nobody has judged yet.
    /// </remarks>
    internal static async Task CarryDraftToCurrentAsync(
        ExpertHubDbContext db, Application draft, CancellationToken ct)
    {
        if (draft.Status != ApplicationStatuses.Draft
            || draft.SchemaVersion == FormSchemaVersions.Current)
        {
            return;
        }
        var currentCodes = await db.FormFields
            .Where(f => f.SchemaVersion == FormSchemaVersions.Current)
            .Select(f => f.FieldCode)
            .ToListAsync(ct);
        var retired = await db.ApplicationFieldValues
            .Where(v => v.ApplicationId == draft.ApplicationId && !currentCodes.Contains(v.FieldCode))
            .ToListAsync(ct);
        db.ApplicationFieldValues.RemoveRange(retired);
        // An answer whose field became a list. One that is still one of the
        // list's options becomes a one-element list (BUG-069: «صباحًا» given
        // when «الفترات المفضلة» was single-choice); anything else — typed
        // cities, the old programme category (BUG-004/BUG-005), «نهاية
        // الأسبوع» — cannot be shown by the list or chosen again from it, and
        // is dropped so the applicant picks afresh.
        var lists = (await db.FormFields
                .Where(f => f.SchemaVersion == FormSchemaVersions.Current && f.InputType == "multi-select")
                .ToListAsync(ct))
            .ToDictionary(f => f.FieldCode, f => ApplicationFormLogic.Parse(f.Definition), StringComparer.Ordinal);
        var listCodes = lists.Keys.ToList();
        var reshaped = (await db.ApplicationFieldValues
                .Where(v => v.ApplicationId == draft.ApplicationId && listCodes.Contains(v.FieldCode))
                .ToListAsync(ct))
            .Where(v => !v.Value.TrimStart().StartsWith('['))
            .ToList();
        foreach (var row in reshaped)
        {
            var conformed = ApplicationFormLogic.ConformToField(
                lists[row.FieldCode], JsonSerializer.Deserialize<JsonElement>(row.Value));
            if (conformed is { } list && list.ValueKind is JsonValueKind.Array)
            {
                row.Value = list.GetRawText();
            }
            else
            {
                db.ApplicationFieldValues.Remove(row);
            }
        }
        await CarryTypedAnswersIntoListsAsync(db, draft, ct);
        draft.SchemaVersion = FormSchemaVersions.Current;
        draft.UpdatedAt = DateTime.UtcNow;
    }

    /// <summary>
    /// BUG-060 — a field that was typed on the draft's version and is a list
    /// with «أخرى» on the current one («التخصص العام»). Nothing typed is lost:
    /// a text equal to an option's name becomes that option, any other text
    /// becomes «أخرى» with the text in the field that names it
    /// (<see cref="ApplicationFormLogic.ConformTextToSelect"/>), entry by entry.
    /// Only a field whose input type changed text → select is touched, so a
    /// stale CODE of a list that stayed a list is never mistaken for text.
    /// </summary>
    private static async Task CarryTypedAnswersIntoListsAsync(
        ExpertHubDbContext db, Application draft, CancellationToken ct)
    {
        var typedBefore = await db.FormFields
            .Where(f => f.SchemaVersion == draft.SchemaVersion
                && (f.InputType == "text" || f.InputType == "textarea"))
            .Select(f => f.FieldCode)
            .ToListAsync(ct);
        var current = (await db.FormFields
                .Where(f => f.SchemaVersion == FormSchemaVersions.Current)
                .ToListAsync(ct))
            .Select(f => ApplicationFormLogic.Parse(f.Definition))
            .ToList();
        var becameLists = current
            .Where(f => f.Type == "select" && typedBefore.Contains(f.Id))
            .ToDictionary(f => f.Id, StringComparer.Ordinal);
        if (becameLists.Count == 0)
        {
            return;
        }
        var codes = becameLists.Keys.ToList();
        var rows = await db.ApplicationFieldValues
            .Where(v => v.ApplicationId == draft.ApplicationId)
            .ToListAsync(ct);
        foreach (var row in rows.Where(r => codes.Contains(r.FieldCode)).ToList())
        {
            var answers = ApplicationFormLogic.ConformTextToSelect(
                becameLists[row.FieldCode], current, JsonSerializer.Deserialize<JsonElement>(row.Value));
            if (answers is null)
            {
                continue;
            }
            foreach (var (code, value) in answers)
            {
                var target = rows.FirstOrDefault(r => r.FieldCode == code
                    && r.EntryId == row.EntryId && r.EntryIndex == row.EntryIndex);
                if (target is null)
                {
                    target = new ApplicationFieldValue
                    {
                        ValueId = Guid.NewGuid(),
                        ApplicationId = draft.ApplicationId,
                        FieldCode = code,
                        EntryId = row.EntryId,
                        EntryIndex = row.EntryIndex,
                        Value = value.GetRawText(),
                    };
                    db.ApplicationFieldValues.Add(target);
                    rows.Add(target);
                }
                else if (target == row || IsBlank(target.Value))
                {
                    // An «أخرى» text the applicant already wrote is kept.
                    target.Value = value.GetRawText();
                }
            }
        }
    }

    private static bool IsBlank(string storedJson) =>
        JsonSerializer.Deserialize<JsonElement>(storedJson) is var v
        && (v.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined
            || (v.ValueKind is JsonValueKind.String && string.IsNullOrWhiteSpace(v.GetString())));

    /// <summary>Explicit draft save — never issues a reference (`BR-0107`).</summary>
    internal static async Task<IResult> SaveDraftAsync(
        ExpertHubDbContext db, Application? draft, SaveDraftInputWire input, CancellationToken ct)
    {
        if (draft is null)
        {
            return Results.Problem(statusCode: 409, detail: "No draft to save.");
        }
        // `P-392` — the identity FAST verified is stored, never the client's.
        input = await ApplicationPrefill.LockIdentityAsync(db, draft, input, ct);
        var invalid = await ApplyDraftInputAsync(db, draft, input, ct);
        if (invalid is not null)
        {
            return invalid;
        }
        draft.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return Results.Ok(await DraftWireAsync(db, draft, ct));
    }

    /// <summary>Removes one attachment from <paramref name="draft"/>.</summary>
    internal static async Task<IResult> RemoveDraftAttachmentAsync(
        ExpertHubDbContext db, Application? draft, RemoveAttachmentInputWire input, CancellationToken ct)
    {
        if (draft is null || !Guid.TryParse(input.AttachmentId, out var id))
        {
            return Results.Problem(statusCode: 404, detail: "Attachment not found.");
        }
        // ⚠️ The upload answers with the ATTACHMENT id and the draft read with
        // the APPLICATION_ATTACHMENT id, so the page can hold either. Matching
        // only one 404'd every removal of a file uploaded in the same visit —
        // the row survived, came back on refresh, was submitted, and still
        // counted against the rule's file limit (RUN-020 / BUG-013).
        var row = await db.ApplicationAttachments.FirstOrDefaultAsync(
            a => (a.ApplicationAttachmentId == id || a.AttachmentId == id)
                && a.ApplicationId == draft.ApplicationId, ct);
        if (row is null)
        {
            return Results.Problem(statusCode: 404, detail: "Attachment not found.");
        }
        db.ApplicationAttachments.Remove(row);
        await db.SaveChangesAsync(ct);
        return Results.Ok((object?)null);
    }

    /// <summary>
    /// EH-TP-05's upload into <paramref name="draft"/> — the applicant's own,
    /// or one a staff member is filling for a nominee (J-02), in which case
    /// <paramref name="uploadedBy"/> is the staff member.
    /// </summary>
    internal static async Task<IResult> UploadDraftAttachmentAsync(
        HttpRequest request,
        ExpertHubDbContext db,
        IDocumentStore store,
        IUploadScanner scanner,
        Application? draft,
        Guid uploadedBy,
        CancellationToken ct)
    {
        if (!request.HasFormContentType)
        {
            return Results.Problem(statusCode: 415, detail: "Expected a multipart upload.");
        }
        var form = await request.ReadFormAsync(ct);
        var file = form.Files.GetFile("file");
        var ruleId = form["ruleId"].ToString();
        if (file is null || file.Length == 0 || string.IsNullOrWhiteSpace(ruleId))
        {
            return Results.Problem(statusCode: 400, detail: "A file and a ruleId are required.");
        }

        if (draft is null)
        {
            return Results.Problem(statusCode: 409, detail: "No draft to attach to.");
        }

        // ⚠️ The form schema serves each rule's `id` as its CODE (`cv`,
        // `qualification`) — see the schema endpoint — so that is what the
        // browser sends back, and that is what `APPLICATION_ATTACHMENT`
        // stores. Parsing it as the internal GUID refused every upload.
        var rule = await db.AttachmentRules.FirstOrDefaultAsync(
            r => r.RuleCode == ruleId && r.SchemaVersion == draft.SchemaVersion, ct);
        if (rule is null)
        {
            return Results.Problem(statusCode: 400, detail: "Unknown attachment rule.");
        }

        // `P-394` — a per-entry rule's file belongs to ONE entry: the second
        // qualification's certificate is its own, and the rule's limit is per
        // entry. Without the entry, every certificate was filed under the
        // first qualification and the second upload hit the limit. An
        // application-level rule has no entry, whatever the client sends.
        string? entryId = null;
        if (rule.PerEntryOf is { Length: > 0 })
        {
            entryId = form["entryId"].ToString();
            if (string.IsNullOrWhiteSpace(entryId) || entryId.Length > 80)
            {
                return Results.Problem(
                    statusCode: 400, detail: "This document belongs to an entry; an entryId is required.");
            }
        }

        // The count first: a refusal must not leave stored bytes behind.
        var already = await db.ApplicationAttachments.CountAsync(
            a => a.ApplicationId == draft.ApplicationId && a.RuleCode == rule.RuleCode
                && a.EntryId == entryId, ct);
        if (already >= rule.MaxCount)
        {
            return Results.Problem(
                statusCode: 422,
                detail: $"This document accepts {rule.MaxCount} file(s).",
                extensions: new Dictionary<string, object?> { ["reason"] = "count" });
        }

        // `ATTACHMENT_RULE.accepted_formats` is stored as the JSON array the
        // owner's field matrix supplies, and read as one — not split on
        // commas, which would keep the brackets and quotes. Format, size,
        // content signature and storage are the ONE pipeline every upload in
        // the product goes through (`AttachmentUploads.StoreAsync`).
        var accepted = (JsonSerializer.Deserialize<string[]>(rule.AcceptedFormats) ?? [])
            .Select(f => f.TrimStart('.').ToLowerInvariant())
            .ToList();
        var (attachment, problem) = await Documents.AttachmentUploads.StoreAsync(
            file, accepted, rule.MaxSizeMb, uploadedBy, db, store, scanner, ct);
        if (problem is not null)
        {
            return problem;
        }

        var now = DateTime.UtcNow;
        db.ApplicationAttachments.Add(new ApplicationAttachment
        {
            ApplicationAttachmentId = Guid.NewGuid(),
            ApplicationId = draft.ApplicationId,
            AttachmentId = attachment!.AttachmentId,
            RuleCode = rule.RuleCode,
            FileName = attachment.FileName,
            SizeBytes = attachment.SizeBytes,
            EntryId = entryId,
        });
        draft.UpdatedAt = now;
        await db.SaveChangesAsync(ct);

        return Results.Ok(new DraftAttachmentWire(
            attachment.AttachmentId.ToString(),
            // The code again, so the page can file it under the rule it
            // rendered — the same id it sent.
            rule.RuleCode,
            attachment.FileName,
            attachment.SizeBytes,
            entryId,
            Documents.AttachmentUploads.DownloadUrl(attachment.AttachmentId)));
    }

    /// <summary>
    /// EH-TP-05's submission of <paramref name="draft"/> — completeness
    /// (`BR-0105`), the reference (`BR-0107`), the notification and the AI
    /// request, in one transaction. Shared by the applicant and by J-02.
    /// </summary>
    internal static async Task<IResult> SubmitDraftAsync(
        ExpertHubDbContext db,
        NotificationDispatcher dispatcher,
        IntegrationHub hub,
        Application? draft,
        SaveDraftInputWire input,
        CancellationToken ct)
    {
        if (draft is null)
        {
            return Results.Problem(statusCode: 409, detail: "No draft to submit.");
        }
        // `P-392` — before the completeness gate, which judges these values.
        input = await ApplicationPrefill.LockIdentityAsync(db, draft, input, ct);
        var invalid = await ApplyDraftInputAsync(db, draft, input, ct);
        if (invalid is not null)
        {
            return invalid;
        }

        // BR-0105 — completeness, against the same schema rows the form
        // renders. The frontend's validation is UX; this is the gate.
        // Judged on the SUBMITTED values (the rows staged above are not
        // yet saved — and must not be until the gate passes).
        var services = input.Services ?? [];
        var values = input.Values ?? new Dictionary<string, JsonElement>();
        var fields = (await db.FormFields
                .Where(f => f.SchemaVersion == draft.SchemaVersion)
                .OrderBy(f => f.OrderIndex)
                .ToListAsync(ct))
            .Select(f => ApplicationFormLogic.Parse(f.Definition))
            .ToList();
        var ruleRows = await db.AttachmentRules
            .Where(r => r.SchemaVersion == draft.SchemaVersion)
            .ToListAsync(ct);
        var rules = ruleRows
            .Select(r => new AttachmentRequirement(
                r.RuleCode,
                JsonSerializer.Deserialize<string[]>(r.RequiredFor) ?? [],
                r.PerEntryOf))
            .ToList();
        var storedFiles = await db.ApplicationAttachments
            .Where(a => a.ApplicationId == draft.ApplicationId)
            .Select(a => new { a.RuleCode, a.EntryId, a.FileName })
            .ToListAsync(ct);
        // BUG-066 — a file stays on a draft through a schema change, so a
        // DOC/DOCX uploaded before the join request became PDF-only is still
        // here. It is not the rule's file any more: it does not count as
        // present, and it is named so the applicant replaces it.
        var acceptedByRule = ruleRows.ToDictionary(
            r => r.RuleCode,
            r => (IReadOnlyCollection<string>)(JsonSerializer.Deserialize<string[]>(r.AcceptedFormats) ?? []),
            StringComparer.Ordinal);
        var wrongFormat = storedFiles
            .Where(a => acceptedByRule.TryGetValue(a.RuleCode, out var formats)
                && !ApplicationFormLogic.IsFormatAccepted(formats, a.FileName))
            .ToList();
        var present = storedFiles
            .Except(wrongFormat)
            .Select(a => new StoredAttachment(a.RuleCode, a.EntryId))
            .ToList();

        // The repeatable sections' answers travel in `entries`, never in
        // the flat values — so they are judged per entry, as the form does.
        var minEntriesBySection = (await db.FormSections
                .Where(s => s.SchemaVersion == draft.SchemaVersion && s.Repeatable != null)
                .ToListAsync(ct))
            .ToDictionary(s => s.SectionCode, s => MinEntries(s.Repeatable!), StringComparer.Ordinal);
        var entries = ApplicationFormLogic.NormalizeEntries(
            fields,
            minEntriesBySection,
            values,
            input.Entries?.ToDictionary(
                pair => pair.Key,
                pair => (IReadOnlyList<FormEntry>)pair.Value
                    .Select(e => new FormEntry(
                        e.EntryId, e.Values ?? new Dictionary<string, JsonElement>()))
                    .ToList(),
                StringComparer.Ordinal));

        var failedFields = ApplicationFormLogic.MissingOrInvalidFields(fields, services, values, entries);
        var missingRules = ApplicationFormLogic.MissingAttachmentRules(rules, services, present, entries);
        // Keyed like `missingAttachmentRuleIds` (`ruleCode` / `ruleCode::entryId`),
        // optional slots included: a DOC/DOCX is refused either way.
        var perEntryOf = ruleRows.ToDictionary(r => r.RuleCode, r => r.PerEntryOf, StringComparer.Ordinal);
        var wrongFormatFiles = wrongFormat
            .Select(a => new WrongFormatAttachmentWire(
                ApplicationFormLogic.AttachmentSlotKey(
                    a.RuleCode, a.EntryId, perEntryOf.GetValueOrDefault(a.RuleCode), entries),
                a.FileName,
                [.. acceptedByRule[a.RuleCode]]))
            .ToList();
        if (services.Count == 0 || failedFields.Count > 0 || missingRules.Count > 0
            || wrongFormatFiles.Count > 0)
        {
            return Results.Problem(
                statusCode: 400,
                detail: "Application is incomplete.",
                extensions: new Dictionary<string, object?>
                {
                    ["fieldErrors"] = failedFields,
                    ["missingAttachmentRuleIds"] = missingRules,
                    ["wrongFormatAttachments"] = wrongFormatFiles,
                });
        }

        var now = DateTime.UtcNow;
        draft.Reference = await NextReferenceAsync(db, now, ct);
        draft.Status = ApplicationStatuses.Submitted;
        draft.SubmittedAt = now;
        draft.UpdatedAt = now;
        // The per-service rows were staged by ApplyDraftInputAsync above,
        // outcome `pending` (BR-0403) — nothing to add twice here.

        // J-01 user flow 7 — the submission confirmation, raised through
        // CAP-07 in the SAME transaction: a notification can never
        // describe a submission that failed to commit.
        // J-02/F3 — a nominee is told an application was submitted on their
        // behalf, with its own template (EV-0102), not the self-service
        // confirmation.
        var nominated = draft.Origin == ApplicationOrigins.InternalNomination;
        await dispatcher.RaiseAsync(
            nominated ? "EV-0102" : "EV-0101",
            new NotificationEventContext(
                SourceEntityId: draft.ApplicationId,
                RecordSubjectUserId: draft.ApplicantUserId,
                ActingStaffUserId: nominated ? draft.NominatedBy : null),
            new Dictionary<string, string> { ["referenceNumber"] = draft.Reference },
            ct);

        // INT-06 (`08` §4.1 — trigger: application submitted). Staged in
        // the SAME transaction, so the provider is never asked about a
        // submission that failed to commit, and the request rides the
        // outbox so a slow model never holds this one open.
        await QueueAiAnalysisAsync(db, hub, draft, ct);

        await db.SaveChangesAsync(ct);
        return Results.Ok(new SubmitApplicationWire(
            draft.ApplicationId.ToString(), draft.Reference, Iso(now)));
    }

    internal static async Task<object> BuildSchemaWireAsync(
        ExpertHubDbContext db, CancellationToken ct, string? version = null)
    {
        var schema = version is null
            ? await db.FormSchemas.SingleAsync(s => s.Status == FormSchemaStatuses.Published, ct)
            : await db.FormSchemas.SingleAsync(s => s.SchemaVersion == version, ct);
        var sections = await db.FormSections
            .Where(s => s.SchemaVersion == schema.SchemaVersion)
            .OrderBy(s => s.OrderIndex)
            .ToListAsync(ct);
        var fields = await db.FormFields
            .Where(f => f.SchemaVersion == schema.SchemaVersion)
            .OrderBy(f => f.OrderIndex)
            .ToListAsync(ct);
        var rules = await db.AttachmentRules
            .Where(r => r.SchemaVersion == schema.SchemaVersion)
            .OrderBy(r => r.RuleCode)
            .ToListAsync(ct);
        return new
        {
            version = schema.SchemaVersion,
            selectableServices = JsonSerializer.Deserialize<string[]>(schema.SelectableServices),
            // `repeatable` is only present on a section that HAS entries, so a
            // schema version from before repeatable groups serves exactly the
            // bytes it always served.
            sections = sections.Select(s => s.Repeatable is { Length: > 0 } repeat
                ? (object)new
                {
                    id = s.SectionCode,
                    titleAr = s.TitleAr,
                    titleEn = s.TitleEn,
                    order = s.OrderIndex,
                    repeatable = JsonSerializer.Deserialize<JsonElement>(repeat),
                }
                : new
                {
                    id = s.SectionCode,
                    titleAr = s.TitleAr,
                    titleEn = s.TitleEn,
                    order = s.OrderIndex,
                }),
            // The stored definition IS the wire field object — served verbatim,
            // so the API's schema is byte-for-byte the one the form renders.
            fields = fields.Select(f => JsonSerializer.Deserialize<JsonElement>(f.Definition)),
            attachments = rules.Select(r => r.PerEntryOf is { Length: > 0 } section
                ? (object)new
                {
                    id = r.RuleCode,
                    labelAr = r.LabelAr,
                    labelEn = r.LabelEn,
                    acceptedFormats = JsonSerializer.Deserialize<string[]>(r.AcceptedFormats),
                    maxSizeMb = r.MaxSizeMb,
                    maxCount = r.MaxCount,
                    requiredFor = JsonSerializer.Deserialize<string[]>(r.RequiredFor),
                    perEntryOf = section,
                }
                : new
                {
                    id = r.RuleCode,
                    labelAr = r.LabelAr,
                    labelEn = r.LabelEn,
                    acceptedFormats = JsonSerializer.Deserialize<string[]>(r.AcceptedFormats),
                    maxSizeMb = r.MaxSizeMb,
                    maxCount = r.MaxCount,
                    requiredFor = JsonSerializer.Deserialize<string[]>(r.RequiredFor),
                }),
        };
    }

    private static async Task<IResult?> ApplyDraftInputAsync(
        ExpertHubDbContext db,
        Application draft,
        SaveDraftInputWire input,
        CancellationToken ct)
    {
        var schema = await db.FormSchemas.SingleAsync(
            s => s.SchemaVersion == draft.SchemaVersion, ct);
        var selectable = JsonSerializer.Deserialize<string[]>(schema.SelectableServices) ?? [];
        var services = input.Services ?? [];
        if (services.Any(s => !selectable.Contains(s)))
        {
            // BR-0113 — Speaker (or anything else) is never self-service.
            return Results.Problem(statusCode: 400, detail: "Unknown or non-selectable service.");
        }
        var knownCodes = await db.FormFields
            .Where(f => f.SchemaVersion == draft.SchemaVersion)
            .Select(f => f.FieldCode)
            .ToListAsync(ct);
        var values = input.Values ?? new Dictionary<string, JsonElement>();
        var entries = input.Entries ?? new Dictionary<string, IReadOnlyList<DraftEntryWire>>();
        if (values.Keys.Any(code => !knownCodes.Contains(code))
            || entries.Values.Any(section => section.Any(entry =>
                (entry.Values ?? new Dictionary<string, JsonElement>())
                    .Keys.Any(code => !knownCodes.Contains(code)))))
        {
            return Results.Problem(statusCode: 400, detail: "Unknown field.");
        }

        // Only a section the schema declares repeatable may carry entries —
        // otherwise a caller could smuggle a second answer past the unique
        // (application, field, entry) index and score a criterion twice.
        var repeatableSections = await db.FormSections
            .Where(s => s.SchemaVersion == draft.SchemaVersion && s.Repeatable != null)
            .Select(s => s.SectionCode)
            .ToListAsync(ct);
        if (entries.Keys.Any(section => !repeatableSections.Contains(section)))
        {
            return Results.Problem(statusCode: 400, detail: "Section is not repeatable.");
        }

        // Replace the requested-services rows only while drafting — after
        // submission they carry per-service outcomes and never churn here.
        var serviceRows = await db.ApplicationServices
            .Where(s => s.ApplicationId == draft.ApplicationId)
            .ToListAsync(ct);
        db.ApplicationServices.RemoveRange(serviceRows);
        foreach (var service in services)
        {
            db.ApplicationServices.Add(new ApplicationServiceEntry
            {
                ApplicationServiceId = Guid.NewGuid(),
                ApplicationId = draft.ApplicationId,
                Service = service,
                Outcome = ServiceOutcomes.Pending,
            });
        }

        var valueRows = await db.ApplicationFieldValues
            .Where(v => v.ApplicationId == draft.ApplicationId)
            .ToListAsync(ct);
        db.ApplicationFieldValues.RemoveRange(valueRows);

        /*
         * ENTRIES FIRST, and they win. A repeatable section's answers land one
         * row per (field, entry); the array position IS the entry index, so
         * removing the middle qualification renumbers the rest — which is why
         * the entry also carries the client's stable id.
         *
         * A caller may send the same field in BOTH shapes (a flat value and
         * entry 0). The entry is the more specific statement, so it is written
         * first and the flat map fills only what it did not cover. The other
         * order silently discarded the first qualification.
         */
        var written = new HashSet<(string Field, int Index)>();
        foreach (var (_, section) in entries)
        {
            for (var index = 0; index < section.Count; index += 1)
            {
                var entry = section[index];
                foreach (var (code, value) in entry.Values ?? new Dictionary<string, JsonElement>())
                {
                    if (!written.Add((code, index)))
                    {
                        continue;
                    }
                    db.ApplicationFieldValues.Add(new ApplicationFieldValue
                    {
                        ValueId = Guid.NewGuid(),
                        ApplicationId = draft.ApplicationId,
                        FieldCode = code,
                        Value = value.GetRawText(),
                        EntryId = entry.EntryId,
                        EntryIndex = index,
                    });
                }
            }
        }
        foreach (var (code, value) in values)
        {
            if (!written.Add((code, 0)))
            {
                continue;
            }
            db.ApplicationFieldValues.Add(new ApplicationFieldValue
            {
                ValueId = Guid.NewGuid(),
                ApplicationId = draft.ApplicationId,
                FieldCode = code,
                Value = value.GetRawText(),
            });
        }
        return null;
    }

    /// <summary>`FORM_SECTION.repeatable`'s `minEntries`; absent reads as 0.</summary>
    private static int MinEntries(string repeatableJson)
    {
        using var document = JsonDocument.Parse(repeatableJson);
        return document.RootElement.TryGetProperty("minEntries", out var min)
            && min.TryGetInt32(out var value)
                ? value
                : 0;
    }

    private static async Task<IReadOnlyDictionary<string, JsonElement>> LoadValuesAsync(
        ExpertHubDbContext db,
        Guid applicationId,
        CancellationToken ct)
    {
        var rows = await db.ApplicationFieldValues
            .Where(v => v.ApplicationId == applicationId)
            .ToListAsync(ct);
        // A repeatable section answers the same field once per entry. The flat
        // map is entry 0 — which is exactly the whole answer for a section that
        // is not repeatable, and for every application written before entries
        // existed. `LoadEntriesAsync` carries the rest.
        return rows
            .GroupBy(r => r.FieldCode, StringComparer.Ordinal)
            .ToDictionary(
                g => g.Key,
                g => JsonSerializer.Deserialize<JsonElement>(
                    g.OrderBy(r => r.EntryIndex).First().Value),
                StringComparer.Ordinal);
    }

    /// <summary>
    /// The repeatable sections' entries, section code → entries in index order.
    /// Returns null when the application has none, so a draft written before
    /// repeatable groups serves the same bytes it always did.
    /// </summary>
    private static async Task<IReadOnlyDictionary<string, IReadOnlyList<DraftEntryWire>>?> LoadEntriesAsync(
        ExpertHubDbContext db,
        Application application,
        CancellationToken ct)
    {
        var rows = await db.ApplicationFieldValues
            .Where(v => v.ApplicationId == application.ApplicationId)
            .Select(v => new EntryValue(v.FieldCode, v.Value, v.EntryId, v.EntryIndex))
            .ToListAsync(ct);
        return await GroupEntriesAsync(db, application.SchemaVersion, rows, ct);
    }

    /// <summary>One value row, as the grouping needs it — the application's and
    /// the trainer profile's tables carry the same four columns.</summary>
    internal sealed record EntryValue(string FieldCode, string Value, string? EntryId, int EntryIndex);

    /// <summary>
    /// Groups a schema version's value rows into its repeatable sections'
    /// entries. Shared by the draft, the submitted application and the trainer
    /// profile, because all three answer the SAME schema and a person who
    /// entered three qualifications must see three everywhere.
    /// </summary>
    internal static async Task<IReadOnlyDictionary<string, IReadOnlyList<DraftEntryWire>>?> GroupEntriesAsync(
        ExpertHubDbContext db,
        string schemaVersion,
        IReadOnlyList<EntryValue> rows,
        CancellationToken ct)
    {
        var repeatable = await db.FormSections
            .Where(s => s.SchemaVersion == schemaVersion && s.Repeatable != null)
            .Select(s => s.SectionCode)
            .ToListAsync(ct);
        if (repeatable.Count == 0)
        {
            return null;
        }
        var sectionOf = await db.FormFields
            .Where(f => f.SchemaVersion == schemaVersion)
            .Select(f => new { f.FieldCode, f.SectionCode })
            .ToDictionaryAsync(f => f.FieldCode, f => f.SectionCode, StringComparer.Ordinal, ct);

        var bySection = new Dictionary<string, IReadOnlyList<DraftEntryWire>>(StringComparer.Ordinal);
        foreach (var section in repeatable)
        {
            var sectionRows = rows
                .Where(r => sectionOf.TryGetValue(r.FieldCode, out var code) && code == section)
                .ToList();
            if (sectionRows.Count == 0)
            {
                continue;
            }
            bySection[section] = [.. sectionRows
                .GroupBy(r => r.EntryIndex)
                .OrderBy(g => g.Key)
                .Select(g => new DraftEntryWire(
                    g.Select(r => r.EntryId).FirstOrDefault(id => id is not null),
                    g.ToDictionary(
                        r => r.FieldCode,
                        r => JsonSerializer.Deserialize<JsonElement>(r.Value),
                        StringComparer.Ordinal)))];
        }
        return bySection.Count == 0 ? null : bySection;
    }

    private static async Task<ApplicationDraftWire> DraftWireAsync(
        ExpertHubDbContext db,
        Application draft,
        CancellationToken ct)
    {
        var services = await db.ApplicationServices
            .Where(s => s.ApplicationId == draft.ApplicationId)
            .Select(s => s.Service)
            .ToListAsync(ct);
        var attachments = await db.ApplicationAttachments
            .Where(a => a.ApplicationId == draft.ApplicationId)
            .ToListAsync(ct);
        return new ApplicationDraftWire(
            draft.ApplicationId.ToString(),
            services,
            await LoadValuesAsync(db, draft.ApplicationId, ct),
            attachments.Select(a => new DraftAttachmentWire(
                a.ApplicationAttachmentId.ToString(), a.RuleCode, a.FileName, a.SizeBytes,
                a.EntryId,
                // A row stored before bytes were kept has nothing to open.
                a.AttachmentId is { } stored ? Documents.AttachmentUploads.DownloadUrl(stored) : null))
                .ToList(),
            Iso(draft.UpdatedAt),
            draft.SchemaVersion,
            await LoadEntriesAsync(db, draft, ct));
    }

    private static async Task<(Application? Application, IResult? Error)> FindOwnedAsync(
        string id,
        HttpContext http,
        ExpertHubDbContext db,
        CancellationToken ct)
    {
        var actor = await ActorResolution.ResolveActorAsync(http, db, ct);
        if (!Guid.TryParse(id, out var applicationId))
        {
            return (null, Results.Problem(statusCode: 404, detail: "Application not found."));
        }
        var application = await db.Applications.FirstOrDefaultAsync(
            a => a.ApplicationId == applicationId && a.ApplicantUserId == actor.UserId, ct);
        return application is null
            ? (null, Results.Problem(statusCode: 404, detail: "Application not found."))
            : (application, null);
    }

    private static async Task<IResult> StageConflictAsync(
        string id,
        HttpContext http,
        ExpertHubDbContext db,
        string detail,
        CancellationToken ct)
    {
        var (application, notFound) = await FindOwnedAsync(id, http, db, ct);
        return application is null ? notFound! : Results.Problem(statusCode: 409, detail: detail);
    }

    private static async Task<IReadOnlyList<string>> CurrentServicesAsync(
        ExpertHubDbContext db,
        Guid applicationId,
        CancellationToken ct) =>
        await db.ApplicationServices
            .Where(s => s.ApplicationId == applicationId && s.Outcome == ServiceOutcomes.Accepted)
            .Select(s => s.Service)
            .ToListAsync(ct);

    /// <summary>
    /// RUN-014 — the status the APPLICANT is shown. The stored status stays
    /// `approval-in-progress` through the agreement's internal run (J-10 routes
    /// on it, and `ScreeningDetailWire.CommitteeApproved` exists because of it),
    /// and `active` is the stored end state; but to the applicant, final
    /// committee approval and a signed agreement both mean «معتمد» — what the
    /// signing step itself promises. `agreement-pending` keeps its own label:
    /// it is the one state asking the applicant to act.
    /// </summary>
    internal static string ApplicantStatus(string stored, bool committeeApproved) => stored switch
    {
        ApplicationStatuses.ApprovalInProgress when committeeApproved => ApplicationStatuses.Approved,
        ApplicationStatuses.Active => ApplicationStatuses.Approved,
        _ => stored,
    };

    private static ApplicationSummaryWire Summary(
        Application application,
        string shownStatus,
        Dictionary<Guid, IReadOnlyList<string>> servicesByApp) =>
        new(
            application.ApplicationId.ToString(),
            application.Reference,
            servicesByApp.TryGetValue(application.ApplicationId, out var services) ? services : [],
            shownStatus,
            Iso(application.CreatedAt),
            application.SubmittedAt is { } submitted ? Iso(submitted) : null,
            Iso(application.UpdatedAt));

    /// <summary>The same detail the trainer's own GET serves — so an action's
    /// response and a refresh can never disagree.</summary>
    internal static async Task<object> DetailWireForAsync(
        ExpertHubDbContext db, Application application, CancellationToken ct) =>
        await DetailWireAsync(db, application, ct);

    /// <param name="interviewLength">How long an interview lasts
    /// (<c>Teams:InterviewMinutes</c>); the default when not given.</param>
    private static async Task<ApplicationDetailWire> DetailWireAsync(
        ExpertHubDbContext db,
        Application application,
        CancellationToken ct,
        TimeSpan? interviewLength = null)
    {
        var serviceRows = await db.ApplicationServices
            .Where(s => s.ApplicationId == application.ApplicationId)
            .ToListAsync(ct);
        var attachments = await db.ApplicationAttachments
            .Where(a => a.ApplicationId == application.ApplicationId)
            .ToListAsync(ct);
        var attachmentRules = await db.AttachmentRules
            .Where(r => r.SchemaVersion == application.SchemaVersion)
            .ToListAsync(ct);
        var interviewBlock = await BuildInterviewBlockAsync(
            db, application, interviewLength ?? Interviews.InterviewMeeting.Length(null), ct);
        // The same state the committee's own gate card reads (`J-09/F6`), so
        // the applicant and the staff never disagree about whether the data
        // has been asked for.
        var bankBlock = await BuildBankBlockAsync(db, application.ApplicantUserId, ct);
        var (agreementState, agreementBlock) =
            await ApplicantAgreementEndpoints.ApplicantViewAsync(db, application, ct);
        var committeeApproved = await db.CommitteeSequences.AnyAsync(
            c => c.ApplicationId == application.ApplicationId
                && c.Status == CommitteeSequenceStatuses.Approved, ct);
        return new ApplicationDetailWire(
            application.ApplicationId.ToString(),
            application.Reference,
            [.. serviceRows.Select(s => s.Service)],
            ApplicantStatus(application.Status, committeeApproved),
            Iso(application.CreatedAt),
            application.SubmittedAt is { } submitted ? Iso(submitted) : null,
            Iso(application.UpdatedAt),
            await TimelineAsync(db, application, ct),
            [.. serviceRows.Select(s => new PerServiceOutcomeWire(s.Service, s.Outcome))],
            application.Status == ApplicationStatuses.Rejected ? application.RejectionReason : null,
            [.. attachments.Select(a =>
            {
                var rule = attachmentRules.FirstOrDefault(r => r.RuleCode == a.RuleCode);
                return new DetailAttachmentWire(
                    a.ApplicationAttachmentId.ToString(),
                    a.FileName,
                    "applicant",
                    new ServiceRequests.LocalizedTextWire(
                        rule?.LabelAr ?? a.RuleCode, rule?.LabelEn ?? a.RuleCode),
                    a.AttachmentId is { } attachmentId
                        ? $"/{ExpertHub.Core.ApiVersions.V1}/attachments/{attachmentId:D}"
                        : null);
            })],
            /*
              * J-09/F6/AC-1 — bank data is asked for the moment final approval
              * completes, and `AC-3` makes the agreement wait on it. So it
              * outranks the agreement decision here: an applicant told to
              * decide on an agreement that cannot be prepared yet would be
              * given the wrong job.
              */
            Action: interviewBlock is not null ? "manage-interview"
                : bankBlock is { State: "requested" } ? "provide-bank-data"
                : agreementState == "awaiting-decision" ? "decide-agreement"
                : "none",
            // The form the applicant answered, and their answers — read
            // through THEIR schema version, never today's, so an application
            // submitted months ago still renders with its own labels.
            FormSchema: await BuildSchemaWireAsync(db, ct, application.SchemaVersion),
            Values: await LoadValuesAsync(db, application.ApplicationId, ct),
            Entries: await LoadEntriesAsync(db, application, ct),
            BankData: bankBlock is null or { State: "not-requested" } ? null : bankBlock,
            Interview: interviewBlock,
            AgreementState: agreementState,
            Agreement: agreementBlock,
            // §0.9 — a separate track, shown only post-signature; a stalled
            // FAST sync never reverts the business status (BE-10 drives it).
            Sync: agreementState == "signed" ? "processing" : "none");
    }

    /// <summary>
    /// J-06 — present from the moment screening proposes slots until the
    /// interview is behind them; null at every other stage, so no interview
    /// UI can render over an interview that does not exist. An exempted
    /// application never had an interview row, so this block is null; the
    /// timeline marks the stage `exempted` (BUG-034), never the reason.
    /// </summary>
    /// <remarks>
    /// <c>phase</c> (BUG-052/053) is the interview as the applicant reads it,
    /// derived from the stored status and the clock: once it is <c>ended</c>
    /// the page shows that it ended, never a request to confirm a time and
    /// never a link into a meeting that is over. A proposal whose time has
    /// passed is not served for choosing — it cannot be attended.
    /// </remarks>
    private static async Task<object?> BuildInterviewBlockAsync(
        ExpertHubDbContext db,
        Application application,
        TimeSpan interviewLength,
        CancellationToken ct)
    {
        var interview = await db.Interviews.FirstOrDefaultAsync(
            i => i.ApplicationId == application.ApplicationId, ct);
        if (interview is null
            || interview.Status == InterviewStatuses.Completed
            || !ApplicationStatuses.Undecided.Contains(application.Status))
        {
            return null;
        }
        var now = DateTime.UtcNow;
        var slots = await db.InterviewSlots
            .Where(s => s.InterviewId == interview.InterviewId && !s.IsSuperseded)
            .OrderBy(s => s.StartsAt)
            .ToListAsync(ct);
        var phase = Interviews.InterviewEndpoints.ApplicantPhaseOf(interview, slots, interviewLength, now);
        var pendingReschedule = interview.RescheduleRequestedAt is { } requestedAt
            ? new { requestedAt = Iso(requestedAt), note = interview.RescheduleNote }
            : null;
        // F1/AC-4 — no deadline to show when there is nothing to decide.
        object? selectionSla = null;
        if (phase == Interviews.InterviewPhases.AwaitingSelection
            && pendingReschedule is null
            && interview.SelectionDueAt is { } dueAt)
        {
            var (state, daysRemaining) = Infrastructure.Applications.BusinessCalendar
                .Countdown(dueAt, now);
            selectionSla = new { slaId = "SLA-0201", state, dueAt = Iso(dueAt), daysRemaining };
        }
        return new
        {
            proposedSlots = slots
                .Where(s => s.SlotId == interview.ConfirmedSlotId || s.StartsAt > now)
                .Select(s => new
                {
                    id = s.SlotId.ToString(),
                    startsAt = Iso(s.StartsAt),
                }),
            selectedSlotId = interview.ConfirmedSlotId?.ToString(),
            selectionSla,
            // F4 — before picking and after confirming, but not once the
            // interview is under way or over: a past interview cannot be
            // moved (a full no-show is staff's call, J-07/F3). The one ended
            // case that keeps it is the lapsed proposal — nothing was ever
            // held, and asking for another time is the way forward.
            canRequestReschedule = interview.RescheduleRequestedAt is null
                && (phase is Interviews.InterviewPhases.AwaitingSelection or Interviews.InterviewPhases.Scheduled
                    || (phase == Interviews.InterviewPhases.Ended && interview.ConfirmedSlotId is null)),
            pendingReschedule,
            ticketNumber = interview.TicketNumber,
            meetingUrl = interview.MeetingUrl,
            phase,
        };
    }

    /// <summary>
    /// BUG-034 (supersedes P-45) — screening exempted the application from the
    /// interview (J-08), so no interview row was ever made.
    /// </summary>
    private static async Task<bool> InterviewExemptedAsync(
        ExpertHubDbContext db, Guid applicationId, CancellationToken ct) =>
        !await db.Interviews.AnyAsync(i => i.ApplicationId == applicationId, ct)
        && await (
            from result in db.ScreeningResults
            join service in db.ApplicationServices on result.ApplicationServiceId equals service.ApplicationServiceId
            where service.ApplicationId == applicationId && result.Decision == "exempt_interview"
            select result).AnyAsync(ct);

    /// <summary>
    /// «مراحل الطلب» — one derivation for the applicant's timeline and the staff
    /// stage pages (P-395), read from the application's stored status and its
    /// stage records: the committee sequence, the screening results (an
    /// exempted interview, BUG-034) and, for a rejected application, the stage
    /// whose decision rejected it. The staff and the applicant never see
    /// different stages, and nothing is mapped on the page.
    /// </summary>
    internal static async Task<IReadOnlyList<TimelineStageWire>> TimelineAsync(
        ExpertHubDbContext db, Application application, CancellationToken ct)
    {
        var committeeApproved = await db.CommitteeSequences.AnyAsync(
            c => c.ApplicationId == application.ApplicationId
                && c.Status == CommitteeSequenceStatuses.Approved, ct);
        return Timeline(application.Status, committeeApproved,
            await InterviewExemptedAsync(db, application.ApplicationId, ct),
            application.Status == ApplicationStatuses.Rejected
                ? await RejectedStageAsync(db, application.ApplicationId, ct)
                : null);
    }

    /// <summary>
    /// The stage whose decision rejected the application: the approval committee
    /// (J-09), the post-interview decision (J-07/F3), or else screening (J-05).
    /// </summary>
    private static async Task<int> RejectedStageAsync(
        ExpertHubDbContext db, Guid applicationId, CancellationToken ct)
    {
        if (await db.CommitteeSequences.AnyAsync(
            c => c.ApplicationId == applicationId
                && c.Status == CommitteeSequenceStatuses.Rejected, ct))
        {
            return 3;
        }
        return await db.Interviews.AnyAsync(
            i => i.ApplicationId == applicationId
                && i.DecisionKind == InterviewServiceDecisions.Reject, ct)
            ? 2
            : 1;
    }

    /// <summary>The mock's `currentStageIndex`/`buildTimeline`, plus
    /// `exempted` for a passed interview stage that screening exempted, and
    /// <paramref name="rejectedStage"/> — where a rejection happened (the
    /// approval stage when it is not given).</summary>
    internal static IReadOnlyList<TimelineStageWire> Timeline(
        string status, bool committeeApproved = false, bool interviewExempted = false,
        int? rejectedStage = null)
    {
        string[] stages = ["submitted", "under-review", "interview", "approval", "agreement", "active"];
        var current = status switch
        {
            // RUN-014 — final approval is behind them; the agreement is next.
            ApplicationStatuses.ApprovalInProgress when committeeApproved => 4,
            ApplicationStatuses.Submitted => 0,
            ApplicationStatuses.UnderReview => 1,
            ApplicationStatuses.InterviewScheduled or ApplicationStatuses.InterviewCompleted => 2,
            ApplicationStatuses.Rejected => rejectedStage ?? 3,
            ApplicationStatuses.ApprovalInProgress => 3,
            ApplicationStatuses.AgreementPending => 4,
            _ => 5,
        };
        var rejected = status == ApplicationStatuses.Rejected;
        return [.. stages.Select((id, index) => new TimelineStageWire(
            id,
            rejected && index == current ? "rejected"
                : index < current ? (interviewExempted && id == "interview" ? "exempted" : "complete")
                : index == current ? "current"
                : "upcoming"))];
    }

    /// <summary>`EH-YYYY-NNNNN`, issued at submission only (`BR-0107`).</summary>
    private static async Task<string> NextReferenceAsync(
        ExpertHubDbContext db,
        DateTime nowUtc,
        CancellationToken ct)
    {
        var prefix = string.Create(CultureInfo.InvariantCulture, $"EH-{nowUtc.Year}-");
        var last = await db.Applications
            .Where(a => a.Reference != null && a.Reference.StartsWith(prefix))
            .OrderByDescending(a => a.Reference)
            .Select(a => a.Reference)
            .FirstOrDefaultAsync(ct);
        return await ReferenceNumbers.NextAsync(db, prefix, last, digits: 5, ct);
    }

    /// <summary>`EH-ASR-YYYY-NNNN` — J-03/F1/AC-3.</summary>
    private static async Task<string> NextRequestReferenceAsync(
        ExpertHubDbContext db,
        DateTime nowUtc,
        CancellationToken ct)
    {
        var prefix = string.Create(CultureInfo.InvariantCulture, $"EH-ASR-{nowUtc.Year}-");
        var last = await db.ServiceRequests
            .Where(r => r.Reference.StartsWith(prefix))
            .OrderByDescending(r => r.Reference)
            .Select(r => r.Reference)
            .FirstOrDefaultAsync(ct);
        return await ReferenceNumbers.NextAsync(db, prefix, last, digits: 4, ct);
    }

    /// <summary>
    /// Queues the advisory analysis of the QUALITATIVE answers only
    /// (`BR-0202`) — the free-text fields, never a name, an identifier, a
    /// contact detail or the reference, and never an attachment.
    /// </summary>
    /// <remarks>
    /// <para>
    /// The scope is read from the form schema rather than listed here: a
    /// field is qualitative when its input type is <c>textarea</c>, which is
    /// the same rule the screening page uses to mark what the AI may read.
    /// Add a free-text question to the form and it is in scope automatically;
    /// change a question to a dropdown and it leaves, with nothing to update
    /// in two places.
    /// </para>
    /// <para>
    /// Nothing is queued when the form has no free-text answers — an empty
    /// request would produce an <c>unavailable</c> row that says nothing
    /// about the provider.
    /// </para>
    /// </remarks>
    private static async Task QueueAiAnalysisAsync(
        ExpertHubDbContext db, IntegrationHub hub, Application application, CancellationToken ct)
    {
        var qualitative = await (
            from field in db.FormFields
            where field.SchemaVersion == application.SchemaVersion && field.InputType == "textarea"
            select field.FieldCode).ToListAsync(ct);
        if (qualitative.Count == 0)
        {
            return;
        }

        var values = await db.ApplicationFieldValues
            .Where(v => v.ApplicationId == application.ApplicationId
                && qualitative.Contains(v.FieldCode))
            .ToListAsync(ct);

        var answers = values
            .Select(v => new QualitativeAnswer(v.FieldCode, DisplayText(v.Value)))
            .Where(a => !string.IsNullOrWhiteSpace(a.Text))
            .ToList();
        if (answers.Count == 0)
        {
            return;
        }

        await hub.EnqueueOutboundAsync(
            IntegrationSystems.AiProvider,
            "screening_analysis",
            "AI_ANALYSIS",
            application.ApplicationId,
            entityVersion: 1,
            operation: "analyze",
            JsonSerializer.Serialize(
                new AiAnalysisRequest(application.ApplicationId, answers),
                AiAnalysisRequest.PayloadOptions),
            ct);
    }

    /// <summary>The stored answer as text — a JSON string unwrapped, anything
    /// else left as written.</summary>
    private static string DisplayText(string storedValue)
    {
        try
        {
            var element = JsonSerializer.Deserialize<JsonElement>(storedValue);
            return element.ValueKind == JsonValueKind.String
                ? element.GetString() ?? string.Empty
                : storedValue;
        }
        catch (JsonException)
        {
            return storedValue;
        }
    }

    /// <summary>
    /// `J-09/F6` — the applicant's own view of the bank-data request: the
    /// state, and the fields once saved so the form can show what is on file.
    /// Shaped exactly like the profile's block, because it is the same
    /// section — it simply has to be reachable before a profile exists.
    /// </summary>
    private static async Task<BankBlockWire?> BuildBankBlockAsync(
        ExpertHubDbContext db, Guid applicantUserId, CancellationToken ct)
    {
        var record = await db.BankData.FirstOrDefaultAsync(b => b.UserId == applicantUserId, ct);
        if (record?.RequestedAt is not { } requestedAt)
        {
            return new BankBlockWire("not-requested", null, null, null, null);
        }
        return new BankBlockWire(
            record.CompletedAt is null ? "requested" : "complete",
            record.CompletedAt is null
                ? null
                : (record.Fields is null
                    ? null
                    : JsonSerializer.Deserialize<Dictionary<string, string>>(record.Fields)),
            Iso(requestedAt),
            record.CompletedAt is { } completedAt ? Iso(completedAt) : null,
            // Only while it is still being asked for: once they have confirmed,
            // what they confirmed is the answer and a suggestion beside it
            // would just invite second-guessing.
            record.CompletedAt is null
                ? await BankPrefill.ForUserAsync(db, applicantUserId, ct)
                : null);
    }

    internal static string Iso(DateTime utc) =>
        new DateTimeOffset(DateTime.SpecifyKind(utc, DateTimeKind.Utc)).ToString(
            "yyyy-MM-dd'T'HH:mm:ss'Z'", CultureInfo.InvariantCulture);
}
