using System.Globalization;
using System.Text.Json;
using ExpertHub.Api.Applications;
using ExpertHub.Api.Auth;
using ExpertHub.Api.Profiles;
using ExpertHub.Api.ServiceRequests;
using ExpertHub.Core.Domain;
using ExpertHub.Infrastructure.Applications;
using ExpertHub.Infrastructure.Assignments;
using ExpertHub.Infrastructure.Fast;
using ExpertHub.Infrastructure.Notifications;
using ExpertHub.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace ExpertHub.Api.Assignments;

/*
 * EH-INT-09 — assignment requests and matching (CAP-05, J-16 + J-17 + J-19),
 * behind `assignmentService.ts` and `reRoutingService.ts`:
 *
 *   GET  v1/internal/assignment-requests
 *   POST v1/internal/assignment-requests
 *   GET  v1/internal/assignment-requests/{id}
 *   GET  v1/internal/assignment-requests/lookups/responsible-employees
 *   GET  v1/internal/assignment-requests/lookups/nominees
 *   GET  v1/internal/assignment-requests/{id}/matching
 *   POST v1/internal/assignment-requests/{id}/matching/run
 *   GET  v1/internal/assignment-requests/{id}/matching/candidates?q=
 *   POST v1/internal/assignment-requests/{id}/pool
 *   POST v1/internal/assignment-requests/{id}/pool/decision
 *   …and the same four, slot-scoped, under /slots/{n} for J-19's re-routing.
 *
 * The structural rules:
 * - Exactly THREE candidates per required person (`BR-0505`, F2/AC-2) — the
 *   pool is refused at any other size, on both the engine and manual paths.
 * - The pool is sent in ONE batch (F3/AC-1); there is no send-one-candidate
 *   operation to reach for.
 * - A decision is PER CANDIDATE (F4/AC-1), never one verdict on the pool.
 * - Re-routing is SLOT-scoped, never request-scoped (`P-95`) — hence the
 *   parallel slot routes rather than a flag on the request ones.
 * - ⚠️ There is no send-offer operation anywhere: J-18/F1/AC-1 has the
 *   SYSTEM create the offer, so it appears when the pool decision names a
 *   first preference (see `OfferService`).
 */

internal sealed record LookupOptionWire(string Value, string LabelAr, string LabelEn);

internal sealed record RequestSummaryWire(
    string RequestId, string Reference, string ServiceType,
    LocalizedTextWire? ProgramName, int RequiredHeadcount, string Status,
    string CreatedAt, string CreatedByName);

/// <remarks>UAT `BUG-040` — <c>Form</c> is the request as the centre entered
/// it, so the matching page shows the whole request, not its reference.</remarks>
internal sealed record RequestDetailWire(
    string RequestId, string Reference, string ServiceType,
    LocalizedTextWire? ProgramName, int RequiredHeadcount, string Status,
    string CreatedAt, string CreatedByName, object? Pulled,
    CreateRequestInputWire? Form = null, LocalizedTextWire? CentreName = null,
    string? ResponsibleEmployeeName = null);

internal sealed record WeightedScoreWire(
    string Criterion, decimal RawScore, decimal Weight, decimal Weighted);

internal sealed record CandidatePriceWire(
    decimal? InClass, decimal? Online, string Currency, string AgreementReference);

/// <remarks><c>PreviousOffer</c> — UAT `BUG-074`: how this person's last offer
/// on THIS request ended, when it ended unaccepted — <c>rejected</c> (they
/// declined) or <c>expired</c> (nobody answered in time) — so the page says so
/// beside their name. Null when they were never offered this request.</remarks>
internal sealed record MatchCandidateWire(
    string TrainerId, string Name, string Classification, decimal? EvaluationOverall,
    IReadOnlyList<WeightedScoreWire> Scores, decimal TotalScore, CandidatePriceWire Price,
    string? PreviousOffer = null);

/// <remarks><c>PreviousOffer</c> — as on <see cref="MatchCandidateWire"/>.</remarks>
internal sealed record ExcludedCandidateWire(
    string TrainerId, string Name, IReadOnlyList<string> Reasons, string? PreviousOffer = null);

internal sealed record MatchingModelWire(
    string Version, IReadOnlyDictionary<string, decimal> Weights, LocalizedTextWire? TieBreakNote);

internal sealed record MatchingRunWire(
    MatchingModelWire Model, IReadOnlyList<MatchCandidateWire> Ranked,
    IReadOnlyList<ExcludedCandidateWire> Excluded, int RequiredPoolSize);

/// <summary>J-17/F2/AC-1 — the manual search, in the run's own two lists: who
/// may be picked, and who matched the name but the matrix rules out, and why
/// (`BUG-039`, `P-378`).</summary>
internal sealed record ManualSearchWire(
    IReadOnlyList<MatchCandidateWire> Ranked, IReadOnlyList<ExcludedCandidateWire> Excluded);

internal sealed record PoolMemberWire(
    string TrainerId, string Name, CandidatePriceWire Price,
    string Decision, int? PreferenceRank, IReadOnlyList<string> OverrideReasons);

/// <remarks><c>ReturnedToMatching</c> — the request's earlier pool is decided,
/// but a slot came back to matching (a named nominee declined, or the Academy
/// de-linked the trainer), so a new pool is due for the open slots.
/// <c>ReRoutingSlots</c> — on the request-scoped read of a decided pool, the
/// numbers of the open slots that ran out and wait for J-19's slot-scoped
/// matching (a whole list rejected, AS-Pool-Rejected «إعادة المطابقة», P-395).
/// Re-routing is per slot (`P-95`), so the page links each one; empty
/// otherwise.</remarks>
internal sealed record CandidatePoolWire(
    string Status, IReadOnlyList<PoolMemberWire> Members, string? SentAt, int RequiredHeadcount,
    bool ReturnedToMatching = false, IReadOnlyList<int>? ReRoutingSlots = null);

internal sealed record MatchingViewerWire(bool CanMatch, bool CanApprove);

/// <summary>UAT `BUG-081` — a person the centre or client named on the
/// request: the trainer-management team reviews them in J-17 before any offer.</summary>
internal sealed record RequestedNomineeWire(string TrainerId, string Name);

/// <remarks><c>RequestedNominees</c> — UAT `BUG-081`: the people the centre or
/// client named, flagged and pre-selected on the page; empty when none.</remarks>
internal sealed record MatchingPayloadWire(
    CandidatePoolWire Pool, MatchingViewerWire Viewer,
    IReadOnlyList<RequestedNomineeWire>? RequestedNominees = null);

internal sealed record CreateRequestInputWire(
    string? CentreId, string? RequestType, string? ResponsibleEmployee,
    string? ProgramName, int? DaysCount, string? DateFrom, string? DateTo,
    string? Period, string? DeliveryMechanism, string? City, string? Language,
    string? TraineeLevel, string? ClientName, string? SpecificNominee,
    string? ConsultationTopic, int? ExpectedHours, string? ConsultationType,
    string? Beneficiary, string? SpecializationDomain, string? AttachmentName,
    string? Notes, bool? DaysCountOther = null, string? AttachmentId = null,
    // J-16/F4/AC-1 — «the number of people needed (a number, with no defined
    // minimum/maximum)». Defaults to one, which is what every request created
    // before this field existed meant. No maximum is invented: the register
    // still records «Minimum / maximum headcount per request — Not defined».
    int? RequiredHeadcount = null,
    // J-16/F5 generalized (owner's ruling, 2026-09-21): a centre may name
    // several specific experts, at most one per slot. `SpecificNominee` above
    // stays accepted so a caller written against the single-value shape keeps
    // working — it is read as a one-element list.
    IReadOnlyList<string>? SpecificNominees = null,
    // Notion «Assignment Matrix» (2026-09-29): «عروض فنية / محاور البرامج» →
    // «مطوّر محتوى أو مدرب». Required only where the type allows several.
    string? ServiceType = null,
    // RUN-030 — the FAST plan the request is for (forms 1–2), and its
    // programme. Set, the plan's operational fields come from FAST
    // (`FastPlanSelection`), and the trainer is later assigned to it (B-07).
    string? FastPlanId = null,
    string? FastProgramId = null,
    // UAT `BUG-080` — new, not yet accredited trainers named by their CV.
    // Stored in `PROSPECTIVE_TRAINER`, not in the form values.
    IReadOnlyList<ProspectiveTrainerInputWire>? ProspectiveTrainers = null,
    // UAT `BUG-079` — «وصف الطلب»: on «برنامج تدريبي خاص» / «ورشة عمل» a
    // written description is enough in place of the brochure. Stored with the
    // rest of the form in `FORM_VALUES` (JSON), so no column is needed.
    string? RequestDescription = null);

internal sealed record SendPoolInputWire(IReadOnlyList<string>? TrainerIds);

internal sealed record PoolCandidateDecisionWire(
    string? TrainerId, string? Decision, int? PreferenceRank);

/// <summary>
/// F4/AC-1 + AC-2. <c>PreferenceOrder</c> is the canonical ranking — the
/// approved trainer ids, most preferred first — and must name exactly the
/// approved candidates. A per-decision <c>PreferenceRank</c> is still honoured
/// when no order is sent, for callers written against the earlier shape.
/// </summary>
internal sealed record PoolDecisionInputWire(
    IReadOnlyList<PoolCandidateDecisionWire>? Decisions,
    IReadOnlyList<string>? PreferenceOrder = null);

/// <summary>The J-16/J-17/J-19 internal surface.</summary>
public static class AssignmentEndpoints
{
    private static readonly string[] RequestTypeField = ["requestType"];

    private static readonly string[] SpecificNomineeField = ["specificNominees"];

    private static readonly string[] HeadcountField = ["requiredHeadcount"];

    private static readonly string[] CentreField = ["centreId"];

    private static readonly string[] AttachmentField = ["attachmentId"];

    /// <summary>A named person not accredited for the requested service —
    /// not a matrix row, the category the matrix applies within.</summary>
    private const string NotAccreditedReason = "not-accredited";

    public static RouteGroupBuilder MapAssignmentEndpoints(this RouteGroupBuilder v1)
    {
        var requests = v1.MapGroup("/internal/assignment-requests")
            .RequireAuthorization(AuthenticationSetup.InternalPolicy);

        // P-351 — every `/{requestId}…` route, once.
        requests.AddEndpointFilter(CentreScopeFilterAsync);

        // F-0501 إنشاء طلب الإسناد — the centre coordinator's own feature.
        requests.MapGet("/", async (HttpContext http, ExpertHubDbContext db, CancellationToken ct) =>
        {
            var rows = await LoadRequestsAsync(db, ct);
            var centres = await CentreScopeAsync(http, db, ct);
            return Results.Ok(rows
                .Where(r => centres is null || InCentres(r.Request, centres))
                .Select(r => r.Summary));
        })
            .WithName("AssignmentRequests")
            // Read by both of J-17's actors: the coordinator who raised the
            // request (`F-0501`) and the staff who match it (`F-0503`).
            .RequireAnyFeature("F-0501", "F-0503");

        requests.MapPost("/", async (
            CreateRequestInputWire input,
            HttpContext http,
            ExpertHubDbContext db,
            NotificationDispatcher dispatcher,
            FastTrainingApi fast,
            ExpertHub.Infrastructure.Documents.IDocumentStore documents,
            ExpertHub.Infrastructure.Documents.IUploadScanner scanner,
            CancellationToken ct) =>
        {
            // P-351 — a centre-scoped requester submits for their own centre,
            // as themselves: the requester is always who they are, and a blank
            // centre is their centre when they have one. Another centre is
            // refused below.
            var actor = await ActorResolution.ResolveActorAsync(http, db, ct);
            var scopedCentres = await CentreScopeAsync(http, db, ct);
            if (scopedCentres is not null)
            {
                input = input with
                {
                    CentreId = string.IsNullOrWhiteSpace(input.CentreId) && scopedCentres.Count == 1
                        ? scopedCentres.Single().ToString()
                        : input.CentreId,
                    ResponsibleEmployee = actor.UserId.ToString(),
                };
            }
            // RUN-030 — a FAST plan fills the plan's fields, and a plan that can
            // no longer be assigned is refused, before the matrix checks them.
            (input, var fastProblem) = await FastPlanSelection.ApplyAsync(input, fast, ct);
            if (fastProblem is not null)
            {
                return fastProblem;
            }
            if (string.IsNullOrWhiteSpace(input.CentreId)
                || string.IsNullOrWhiteSpace(input.RequestType)
                || string.IsNullOrWhiteSpace(input.ResponsibleEmployee))
            {
                return Results.Problem(statusCode: 400, detail: "required-field-missing");
            }
            // Notion «Assignment Matrix» — the type must be one of the approved
            // ten, and its form's required fields and values must hold.
            // «اسم المركز» — one of the approved operational centres, by id.
            if (!Guid.TryParse(input.CentreId, out var centreValueId)
                || (scopedCentres is not null && !scopedCentres.Contains(centreValueId))
                || !await db.ReferenceValues.AnyAsync(
                    v => v.ValueId == centreValueId
                        && v.ListCode == AssignmentCentres.ListCode
                        && v.IsActive, ct))
            {
                return Results.Problem(
                    statusCode: 400,
                    detail: "invalid-field-value",
                    extensions: new Dictionary<string, object?> { ["fields"] = CentreField });
            }
            var rule = CentreRequestMatrix.RuleFor(input.RequestType);
            if (rule is null)
            {
                return Results.Problem(
                    statusCode: 400,
                    detail: "invalid-field-value",
                    extensions: new Dictionary<string, object?> { ["fields"] = RequestTypeField });
            }
            var (missingFields, invalidFields) = CentreRequestMatrix.Check(rule, input);
            if (missingFields.Count > 0)
            {
                return Results.Problem(
                    statusCode: 400,
                    detail: "required-field-missing",
                    extensions: new Dictionary<string, object?> { ["fields"] = missingFields });
            }
            if (invalidFields.Count > 0)
            {
                return Results.Problem(
                    statusCode: 400,
                    detail: "invalid-field-value",
                    extensions: new Dictionary<string, object?> { ["fields"] = invalidFields });
            }
            // «النشرة التعريفية» / «المرفقات» — the uploaded DOCUMENT, by id
            // (`POST internal/attachments`), not a file name. Requests saved
            // before this carry only the name, and still read.
            var brochure = await Documents.AttachmentUploads.FindAsync(db, input.AttachmentId, ct)
                // RUN-030 / P-363 — a request linked to a FAST plan or
                // programme may take the programme's prospectus.
                ?? (string.IsNullOrWhiteSpace(input.FastProgramId)
                    ? null
                    : await FastPlanSelection.ProspectusAsync(
                        fast, input.FastProgramId, actor.UserId, db, documents, scanner, ct));
            // UAT `BUG-079` — on the types that allow it, a description with no
            // document at all is enough. A document that was named but is not
            // stored is still refused: that is a broken upload, not a choice.
            var describedInstead = brochure is null
                && CentreRequestMatrix.AcceptsDescriptionForBrochure(rule)
                && string.IsNullOrWhiteSpace(input.AttachmentId)
                && !string.IsNullOrWhiteSpace(input.RequestDescription);
            if (brochure is null && !describedInstead)
            {
                return Results.Problem(
                    statusCode: 400,
                    detail: "required-field-missing",
                    extensions: new Dictionary<string, object?> { ["fields"] = AttachmentField });
            }
            // UAT `BUG-042` — the stored form names the document by ID even when
            // it is FAST's prospectus copied in here: the offer serves the file
            // from that id, and a form carrying only the name had nothing to show.
            if (brochure is not null)
            {
                input = input with
                {
                    AttachmentId = brochure.AttachmentId.ToString(),
                    AttachmentName = brochure.FileName,
                };
            }
            var headcount = input.RequiredHeadcount ?? 1;
            if (headcount < 1)
            {
                return Results.Problem(
                    statusCode: 400,
                    detail: "invalid-field-value",
                    extensions: new Dictionary<string, object?> { ["fields"] = HeadcountField });
            }

            // The single legacy value and the list are the same field; reading
            // them together is what keeps an older caller working.
            var requestedNominees = (input.SpecificNominees ?? [])
                .Concat(input.SpecificNominee is { Length: > 0 } legacy ? [legacy] : [])
                .Where(id => !string.IsNullOrWhiteSpace(id))
                .ToList();
            var namedTrainerIds = new List<Guid>();
            foreach (var candidateId in requestedNominees)
            {
                if (!Guid.TryParse(candidateId, out var named)
                    || !await db.TrainerProfiles.AnyAsync(p => p.TrainerId == named, ct))
                {
                    return Results.Problem(
                        statusCode: 400,
                        detail: "invalid-field-value",
                        extensions: new Dictionary<string, object?> { ["fields"] = SpecificNomineeField });
                }
                if (namedTrainerIds.Contains(named))
                {
                    return Results.Problem(
                        statusCode: 400,
                        detail: "duplicate-nominee",
                        extensions: new Dictionary<string, object?> { ["fields"] = SpecificNomineeField });
                }
                namedTrainerIds.Add(named);
            }
            if (namedTrainerIds.Count > headcount)
            {
                return Results.Problem(
                    statusCode: 400,
                    detail: "nominees-exceed-headcount",
                    extensions: new Dictionary<string, object?> { ["fields"] = SpecificNomineeField });
            }
            // UAT `BUG-080` — the referrals, checked before anything is created.
            var (referrals, referralProblem) = await ProspectiveTrainers.ValidateAsync(
                db, input.ProspectiveTrainers, actor.UserId, ct);
            if (referralProblem is not null)
            {
                return referralProblem;
            }
            // UAT `BUG-081` — the centre's choice is read back in J-17 from the
            // form values, so it is stored as ONE list whichever shape it came in.
            // The referrals live in their own table, not twice.
            input = input with
            {
                SpecificNominees = [.. namedTrainerIds.Select(id => id.ToString())],
                SpecificNominee = null,
                ProspectiveTrainers = null,
            };
            var now = DateTime.UtcNow;
            var request = new AssignmentRequest
            {
                RequestId = Guid.NewGuid(),
                Reference = await NextReferenceAsync(db, now, ct),
                ServiceType = CentreRequestMatrix.ServiceFor(rule, input),
                RequestType = input.RequestType,
                CentreId = input.CentreId,
                ResponsibleEmployee = input.ResponsibleEmployee,
                // J-16/F4/AC-1 — the centre's own number. The workbook carried
                // no headcount column (`DM-GAP-06`), so this defaulted to ONE
                // «until the owner says otherwise»; the owner said otherwise on
                // 2026-09-21. The chain was already headcount-aware (slots,
                // pool size at 3 per slot), so this is the field, not a rewrite.
                RequiredHeadcount = headcount,
                Status = AssignmentRequestStatuses.Matching,
                FormValues = JsonSerializer.Serialize(input, WireJson),
                CreatedBy = actor.UserId,
                CreatedAt = now,
            };
            db.AssignmentRequests.Add(request);
            for (var number = 1; number <= request.RequiredHeadcount; number++)
            {
                db.AssignmentSlots.Add(new AssignmentSlot
                {
                    SlotId = Guid.NewGuid(),
                    RequestId = request.RequestId,
                    SlotNumber = number,
                    FastSyncState = "none",
                });
            }

            /*
             * J-16/F5, as changed by the owner's CR (UAT `BUG-081`, reversing
             * F5/AC-3): a person the centre or client names NO LONGER skips
             * matching or receives the offer directly. The trainer-management
             * team reviews them first, in J-17, where they are flagged as the
             * centre's choice and pre-selected; the offer then follows the
             * ordinary pool → requesting-party decision path, like anyone
             * else's. The choice itself is kept in the request's form values
             * (`specificNominees`) — that is what J-17 reads.
             *
             * Governance still applies at submission: someone not accredited
             * for this service, or failing an exclusionary row, cannot be
             * named, and nothing is created.
             */
            if (namedTrainerIds.Count > 0)
            {
                var candidates = await CandidateInputsAsync(db, ct);
                var model = await db.MatchingModels.SingleAsync(m => m.IsActive, ct);
                var context = ContextFor(request);
                var weights = MatchingEngine.ParseWeights(model.Weights);

                // Every named expert is checked SEPARATELY and the whole
                // request is refused on the first failure — naming four people
                // and silently dropping one is the outcome this must not have.
                // `trainerId` says WHICH card the page should point at.
                foreach (var trainerId in namedTrainerIds)
                {
                    var candidate = candidates.First(c => c.TrainerId == trainerId);
                    var reasons = RulesFailedBy(candidate, context, weights);
                    if (reasons.Count > 0)
                    {
                        return Results.Problem(
                            statusCode: 400,
                            detail: "nominee-not-eligible",
                            extensions: new Dictionary<string, object?>
                            {
                                ["reasons"] = reasons,
                                ["trainerId"] = trainerId.ToString(),
                                ["fields"] = SpecificNomineeField,
                            });
                    }
                }
            }

            // UAT `BUG-080` — the slot does not wait for them: the request still
            // goes to matching; the referrals are tracked alongside it.
            await ProspectiveTrainers.AddAsync(db, dispatcher, request, referrals, now, ct);

            await db.SaveChangesAsync(ct);
            return Results.Ok(await SummaryAsync(db, request, ct));
        })
            .WithName("CreateAssignmentRequest")
            .RequireFeature("F-0501");

        // RUN-030 / BUG-004 — FAST programme → plan → pulled fields.
        FastPlanSelection.MapFastPlanLookups(requests);

        // UAT `BUG-080` — the new trainers named by their CV, tracked by the team.
        ProspectiveTrainers.MapProspectiveTrainerEndpoints(requests);

        // «اسم المركز» — the approved operational centres (Assignment Matrix).
        // Not `/internal/centres`: that list is access scope, and empty (`P-276`).
        requests.MapGet("/lookups/centres", async (
            HttpContext http, ExpertHubDbContext db, CancellationToken ct) =>
        {
            // P-351 — a centre-scoped requester is offered their own centre only.
            var scope = await CentreScopeAsync(http, db, ct);
            var centres = await db.ReferenceValues.AsNoTracking()
                .Where(v => v.ListCode == AssignmentCentres.ListCode && v.IsActive)
                .OrderBy(v => v.SortOrder)
                .ToListAsync(ct);
            return Results.Ok(centres
                .Where(v => scope is null || scope.Contains(v.ValueId))
                .Select(v => new LookupOptionWire(
                v.ValueId.ToString(), v.LabelAr, v.LabelEn)));
        })
            .WithName("AssignmentCentreLookup")
            .RequireAnyFeature("F-0501", "F-0503");

        requests.MapGet("/lookups/responsible-employees", async (
            HttpContext http, ExpertHubDbContext db, CancellationToken ct) =>
        {
            // P-351 — a centre-scoped requester is the requester: only themselves.
            var self = await CentreScopeAsync(http, db, ct) is null
                ? (Guid?)null
                : (await ActorResolution.ResolveActorAsync(http, db, ct)).UserId;
            var staff = await db.Users
                .Where(u => u.IsEmployee && u.IsActive && (self == null || u.UserId == self))
                .OrderBy(u => u.FullNameAr)
                .ToListAsync(ct);
            return Results.Ok(staff.Select(u => new LookupOptionWire(
                u.UserId.ToString(), u.FullNameAr, u.FullNameEn)));
        })
            .WithName("ResponsibleEmployeeLookup")
            .RequireAnyFeature("F-0501", "F-0503");

        requests.MapGet("/lookups/nominees", async (
            string? service, ExpertHubDbContext db, CancellationToken ct) =>
        {
            // «إضافة مدرب/استشاري محدد» — J-16/F5/AC-1: the people currently
            // approved FOR THAT SERVICE. With `service`, only those accredited
            // for it whose file an agreement keeps active or idle; without it,
            // every accredited trainer, as before.
            var rows = await (
                from profile in db.TrainerProfiles
                join user in db.Users on profile.UserId equals user.UserId
                orderby user.FullNameAr
                select new { profile.TrainerId, user.FullNameAr, user.FullNameEn })
                .ToListAsync(ct);
            if (!string.IsNullOrWhiteSpace(service))
            {
                var eligible = (await CandidateInputsAsync(db, ct))
                    .Where(c => c.AccreditedServices.Contains(service)
                        && c.FileStatus is TrainerFileStatuses.Active or TrainerFileStatuses.Idle)
                    .Select(c => c.TrainerId)
                    .ToHashSet();
                rows = [.. rows.Where(r => eligible.Contains(r.TrainerId))];
            }
            return Results.Ok(rows.Select(r => new LookupOptionWire(
                r.TrainerId.ToString(), r.FullNameAr, r.FullNameEn)));
        })
            .WithName("NomineeLookup")
            .RequireAnyFeature("F-0501", "F-0503");

        requests.MapGet("/{requestId}", async (
            string requestId, ExpertHubDbContext db, CancellationToken ct) =>
        {
            var request = await FindAsync(requestId, db, ct);
            if (request is null)
            {
                return Results.Problem(statusCode: 404, detail: "Assignment request not found.");
            }
            var summary = await SummaryAsync(db, request, ct);
            var form = JsonSerializer.Deserialize<CreateRequestInputWire>(request.FormValues, WireJson);
            var centre = Guid.TryParse(request.CentreId, out var centreId)
                ? await db.ReferenceValues.AsNoTracking().FirstOrDefaultAsync(v => v.ValueId == centreId, ct)
                : null;
            var responsible = Guid.TryParse(request.ResponsibleEmployee, out var responsibleId)
                ? await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.UserId == responsibleId, ct)
                : null;
            return Results.Ok(new RequestDetailWire(
                summary.RequestId, summary.Reference, summary.ServiceType, summary.ProgramName,
                summary.RequiredHeadcount, summary.Status, summary.CreatedAt, summary.CreatedByName,
                // ⚠️ FAST's plan payload is not stored: a FAST-linked request
                // (RUN-030) keeps what FAST filled in its form values, with
                // `fastPlanId`, so this stays NULL rather than a second copy.
                Pulled: null,
                // UAT `BUG-040` — the whole request, as entered, so the people
                // deciding on candidates see what the candidates are for.
                Form: form,
                CentreName: centre is null ? null : new LocalizedTextWire(centre.LabelAr, centre.LabelEn),
                // Requests saved before `P-351` may carry a typed name here.
                ResponsibleEmployeeName: responsible?.FullNameAr ?? request.ResponsibleEmployee));
        })
            .WithName("AssignmentRequestDetail")
            .RequireAnyFeature("F-0501", "F-0503");

        /* ── J-17 — matching, request-scoped ───────────────────────────────── */

        requests.MapGet("/{requestId}/matching", async (
            string requestId, HttpContext http, ExpertHubDbContext db, CancellationToken ct) =>
        {
            var request = await FindAsync(requestId, db, ct);
            if (request is null)
            {
                return Results.Problem(statusCode: 404, detail: "Assignment request not found.");
            }
            return Results.Ok(new MatchingPayloadWire(
                await PoolWireAsync(db, request, slotId: null, ct),
                // P-J9 — J-17 has two actors, so the rights are served — and
                // served from the viewer's REAL grants, not a constant `true`.
                await ViewerAsync(http, db, ct),
                await RequestedNomineesAsync(db, request, ct)));
        })
            .WithName("RequestMatching")
            .RequireAnyFeature("F-0503", "F-0504");

        requests.MapPost("/{requestId}/matching/run", (
            string requestId, HttpContext http, ExpertHubDbContext db, CancellationToken ct) =>
            RunMatchingAsync(requestId, slotNumber: null, http, db, ct))
            .WithName("RunMatching")
            .RequireFeature("F-0502");

        requests.MapGet("/{requestId}/matching/candidates", (
            string requestId, string? q, ExpertHubDbContext db, CancellationToken ct) =>
            SearchCandidatesAsync(requestId, slotNumber: null, q, db, ct))
            .WithName("SearchCandidates")
            .RequireFeature("F-0503");

        requests.MapPost("/{requestId}/pool", (
            string requestId, SendPoolInputWire input, ExpertHubDbContext db,
            NotificationDispatcher dispatcher, CancellationToken ct) =>
            SendPoolAsync(requestId, slotNumber: null, input, db, dispatcher, ct))
            .WithName("SendPool")
            .RequireFeature("F-0503");

        requests.MapPost("/{requestId}/pool/decision", (
            string requestId, PoolDecisionInputWire input, ExpertHubDbContext db,
            NotificationDispatcher dispatcher, CancellationToken ct) =>
            DecidePoolAsync(requestId, slotNumber: null, input, db, dispatcher, ct))
            .WithName("DecidePool")
            .RequireFeature("F-0504");

        /* ── J-19 — the same four, SLOT-scoped (`P-95`) ────────────────────── */

        requests.MapGet("/{requestId}/slots/{slotNumber:int}/cycle", async (
            string requestId, int slotNumber, HttpContext http, ExpertHubDbContext db, CancellationToken ct) =>
        {
            var found = await FindSlotAsync(requestId, slotNumber, db, ct);
            if (found is null)
            {
                return Results.Problem(statusCode: 404, detail: "Slot not found.");
            }
            var (request, slot) = found.Value;
            var cycles = await db.SlotCycles
                .Where(c => c.SlotId == slot.SlotId)
                .OrderBy(c => c.CycleNumber)
                .ToListAsync(ct);
            var current = cycles.LastOrDefault();
            var siblings = await db.AssignmentSlots
                .Where(s => s.RequestId == request.RequestId && s.SlotId != slot.SlotId)
                .ToListAsync(ct);
            var offers = await db.AssignmentOffers
                .Where(o => siblings.Select(s => s.SlotId).Contains(o.SlotId))
                .ToListAsync(ct);
            var slotOffers = await db.AssignmentOffers
                .Where(o => o.SlotId == slot.SlotId)
                .OrderBy(o => o.SentAt)
                .ToListAsync(ct);
            var names = await TrainerNamesAsync(db, ct);
            var outcomes = await OfferService.OutcomesAsync(db, slotOffers, ct);

            return Results.Ok(new
            {
                reference = request.Reference,
                slotNumber,
                // Counted, never capped (F2/AC-3). Null before the slot has
                // ever been exhausted.
                cycleNumber = current?.CycleNumber ?? 0,
                status = current?.Status,
                exhausted = slot.Exhausted,
                confirmed = slot.ConfirmedEngagementId is not null,
                pool = await PoolWireAsync(db, request, slot.SlotId, ct),
                cycles = cycles.Select(c => new
                {
                    cycleNumber = c.CycleNumber,
                    status = c.Status,
                    poolId = c.PoolId?.ToString(),
                    openedAt = ApplicationEndpoints.Iso(c.CreatedAt),
                }),
                // J-19/F1/AC-5 — who was already offered this slot, and how it
                // ended — including an engagement ended AFTER acceptance, by the
                // trainer or by the Academy (UAT `BUG-048`). They may be
                // re-included in a new pool.
                previouslyOffered = slotOffers.Select(o => new
                {
                    offerId = o.OfferId.ToString(),
                    trainerId = o.TrainerId.ToString(),
                    trainerName = names.GetValueOrDefault(o.TrainerId, string.Empty),
                    outcome = outcomes[o.OfferId],
                    sentAt = ApplicationEndpoints.Iso(o.SentAt),
                    respondedAt = o.RespondedAt is { } at ? ApplicationEndpoints.Iso(at) : null,
                }),
                viewer = await ViewerAsync(http, db, ct),
                siblings = siblings.OrderBy(s => s.SlotNumber).Select(s => new
                {
                    slotNumber = s.SlotNumber,
                    state = s.ConfirmedEngagementId is not null ? "confirmed"
                        : s.Exhausted ? "exhausted"
                        : offers.Any(o => o.SlotId == s.SlotId
                            && o.Status == OfferStatuses.AwaitingResponse) ? "awaiting-response"
                        : "no-offer",
                }),
            });
        })
            .WithName("SlotCycle")
            .RequireAnyFeature("F-0503", "F-0504");

        requests.MapPost("/{requestId}/slots/{slotNumber:int}/matching/run", (
            string requestId, int slotNumber, HttpContext http, ExpertHubDbContext db,
            CancellationToken ct) =>
            RunMatchingAsync(requestId, slotNumber, http, db, ct))
            .WithName("RunSlotMatching")
            .RequireFeature("F-0502");

        requests.MapGet("/{requestId}/slots/{slotNumber:int}/matching/candidates", (
            string requestId, int slotNumber, string? q, ExpertHubDbContext db,
            CancellationToken ct) =>
            SearchCandidatesAsync(requestId, slotNumber, q, db, ct))
            .WithName("SearchSlotCandidates")
            .RequireFeature("F-0503");

        requests.MapPost("/{requestId}/slots/{slotNumber:int}/pool", (
            string requestId, int slotNumber, SendPoolInputWire input, ExpertHubDbContext db,
            NotificationDispatcher dispatcher, CancellationToken ct) =>
            SendPoolAsync(requestId, slotNumber, input, db, dispatcher, ct))
            .WithName("SendSlotPool")
            .RequireFeature("F-0503");

        requests.MapPost("/{requestId}/slots/{slotNumber:int}/pool/decision", (
            string requestId, int slotNumber, PoolDecisionInputWire input, ExpertHubDbContext db,
            NotificationDispatcher dispatcher, CancellationToken ct) =>
            DecidePoolAsync(requestId, slotNumber, input, db, dispatcher, ct))
            .WithName("DecideSlotPool")
            .RequireFeature("F-0504");

        return v1;
    }

    /* ── the four operations, shared by both scopes ────────────────────────── */

    private static async Task<IResult> RunMatchingAsync(
        string requestId, int? slotNumber, HttpContext http, ExpertHubDbContext db,
        CancellationToken ct)
    {
        var request = await FindAsync(requestId, db, ct);
        if (request is null)
        {
            return Results.Problem(statusCode: 404, detail: "Assignment request not found.");
        }
        Guid? slotId = null;
        if (slotNumber is { } number)
        {
            var found = await FindSlotAsync(requestId, number, db, ct);
            if (found is null)
            {
                return Results.Problem(statusCode: 404, detail: "Slot not found.");
            }
            slotId = found.Value.Slot.SlotId;
        }

        var actor = await ActorResolution.ResolveActorAsync(http, db, ct);
        var model = await db.MatchingModels.SingleAsync(m => m.IsActive, ct);
        var weights = MatchingEngine.ParseWeights(model.Weights);
        var context = ContextFor(request);
        var candidates = await CandidateInputsAsync(db, ct);
        var result = MatchingEngine.Match(context, candidates, weights);

        var run = new MatchingRun
        {
            RunId = Guid.NewGuid(),
            RequestId = request.RequestId,
            SlotId = slotId,
            MatchingModelId = model.MatchingModelId,
            RequiredPoolSize = Matching.PoolSizeFor(
                slotNumber is null ? Math.Max(1, await OpenSlotCountAsync(db, request.RequestId, ct)) : 1),
            RunBy = actor.UserId,
            RunAt = DateTime.UtcNow,
        };
        db.MatchingRuns.Add(run);
        for (var index = 0; index < result.Ranked.Count; index++)
        {
            var ranked = result.Ranked[index];
            db.MatchCandidates.Add(new MatchCandidate
            {
                MatchCandidateId = Guid.NewGuid(),
                RunId = run.RunId,
                TrainerId = ranked.TrainerId,
                WeightedScores = JsonSerializer.Serialize(ranked.Scores, WireJson),
                TotalScore = ranked.TotalScore,
                Rank = index + 1,
            });
        }
        foreach (var excluded in result.Excluded)
        {
            db.MatchExclusions.Add(new MatchExclusion
            {
                ExclusionId = Guid.NewGuid(),
                RunId = run.RunId,
                TrainerId = excluded.TrainerId,
                Reasons = JsonSerializer.Serialize(excluded.Reasons, WireJson),
            });
        }
        await db.SaveChangesAsync(ct);

        var names = await TrainerNamesAsync(db, ct);
        var prices = await PricesAsync(db, ct);
        var previous = await PreviousOffersAsync(db, request.RequestId, ct);
        return Results.Ok(new MatchingRunWire(
            new MatchingModelWire(
                model.Version,
                weights,
                model.TieBreakNoteAr is null
                    ? null
                    : new LocalizedTextWire(model.TieBreakNoteAr, model.TieBreakNoteEn ?? model.TieBreakNoteAr)),
            [.. result.Ranked.Select(r => CandidateWire(r, names, prices, previous))],
            [.. result.Excluded.Select(e => new ExcludedCandidateWire(
                e.TrainerId.ToString(),
                names.GetValueOrDefault(e.TrainerId, string.Empty),
                e.Reasons,
                previous.GetValueOrDefault(e.TrainerId)))],
            run.RequiredPoolSize));
    }

    /// <summary>
    /// The MANUAL search (J-17/F2/AC-1): staff look a trainer up by name and
    /// pick that person. It answers in the run's own two lists: <c>ranked</c>
    /// holds who meets the matching rules, <c>excluded</c> holds who matched
    /// the name but does not, WITH the reasons. Both may be selected.
    /// </summary>
    /// <remarks>
    /// `P-388`, owner ruling (2026-11-01): «Staff can select any trainer
    /// manually, even if the trainer doesn't meet the matching criteria.» So
    /// the search covers every trainer, a person not accredited for the
    /// requested service included, and `SendPoolAsync` records what was
    /// overridden rather than refusing it.
    /// </remarks>
    private static async Task<IResult> SearchCandidatesAsync(
        string requestId, int? slotNumber, string? query, ExpertHubDbContext db,
        CancellationToken ct)
    {
        _ = slotNumber; // the matrix does not vary by slot; the pool does.
        var request = await FindAsync(requestId, db, ct);
        if (request is null)
        {
            return Results.Problem(statusCode: 404, detail: "Assignment request not found.");
        }
        var model = await db.MatchingModels.SingleAsync(m => m.IsActive, ct);
        var weights = MatchingEngine.ParseWeights(model.Weights);
        var candidates = await CandidateInputsAsync(db, ct);
        var context = ContextFor(request);
        var result = MatchingEngine.Match(context, candidates, weights);

        var names = await TrainerNamesAsync(db, ct);
        var englishNames = await (
            from profile in db.TrainerProfiles
            join user in db.Users on profile.UserId equals user.UserId
            select new { profile.TrainerId, user.FullNameEn })
            .ToDictionaryAsync(x => x.TrainerId, x => x.FullNameEn, ct);
        var prices = await PricesAsync(db, ct);
        var previous = await PreviousOffersAsync(db, request.RequestId, ct);
        // UAT `BUG-039` — every word of the query, in either name, whatever
        // letter forms were typed: «احمد العتيبي» finds «أحمد بن سعد العتيبي».
        bool Hit(Guid trainerId) => MatchText.NameMatches(
            query, names.GetValueOrDefault(trainerId), englishNames.GetValueOrDefault(trainerId));
        return Results.Ok(new ManualSearchWire(
            [.. result.Ranked.Where(r => Hit(r.TrainerId)).Select(r => CandidateWire(r, names, prices, previous))],
            [.. candidates.Where(c => Hit(c.TrainerId))
                .Select(c => (c.TrainerId, Reasons: RulesFailedBy(c, context, weights)))
                .Where(c => c.Reasons.Count > 0)
                .Select(c => new ExcludedCandidateWire(
                    c.TrainerId.ToString(),
                    names.GetValueOrDefault(c.TrainerId, string.Empty),
                    c.Reasons,
                    previous.GetValueOrDefault(c.TrainerId)))]));
    }

    private static async Task<IResult> SendPoolAsync(
        string requestId, int? slotNumber, SendPoolInputWire input, ExpertHubDbContext db,
        NotificationDispatcher dispatcher, CancellationToken ct)
    {
        var request = await FindAsync(requestId, db, ct);
        if (request is null)
        {
            return Results.Problem(statusCode: 404, detail: "Assignment request not found.");
        }
        Guid? slotId = null;
        // Three per slot STILL WAITING for a person: on a fresh request that is
        // every slot; once some are named, offered or filled, only the rest.
        var headcount = await OpenSlotCountAsync(db, request.RequestId, ct);
        if (slotNumber is { } number)
        {
            var found = await FindSlotAsync(requestId, number, db, ct);
            if (found is null)
            {
                return Results.Problem(statusCode: 404, detail: "Slot not found.");
            }
            slotId = found.Value.Slot.SlotId;
            headcount = 1; // a re-routed slot needs one person, so three candidates.
        }
        else if (headcount == 0)
        {
            return Results.Problem(statusCode: 409, detail: "no-open-slot");
        }

        var trainerIds = (input.TrainerIds ?? []).Distinct().ToList();
        // BR-0505 / F2/AC-2 — «no fewer, no more», on BOTH paths.
        if (trainerIds.Count != Matching.PoolSizeFor(headcount))
        {
            return Results.Problem(
                statusCode: 400,
                detail: "pool-size",
                extensions: new Dictionary<string, object?>
                {
                    ["requiredPoolSize"] = Matching.PoolSizeFor(headcount),
                    ["received"] = trainerIds.Count,
                });
        }
        var ids = trainerIds.Select(Guid.Parse).ToList();

        // `P-388` — staff may pick anyone (owner ruling 2026-11-01). A rule a
        // pick does not meet no longer refuses the pool; it travels with the
        // member, so the party approving the pool sees what was overridden.
        // The exception is a double booking, which no pick may override.
        var model = await db.MatchingModels.SingleAsync(m => m.IsActive, ct);
        var context = ContextFor(request);
        var weights = MatchingEngine.ParseWeights(model.Weights);
        var candidates = await CandidateInputsAsync(db, ct);
        var overrides = new Dictionary<Guid, IReadOnlyList<string>>();
        foreach (var id in ids)
        {
            var candidate = candidates.FirstOrDefault(c => c.TrainerId == id);
            if (candidate is null)
            {
                return Results.Problem(statusCode: 400, detail: "unknown-candidate");
            }
            overrides[id] = RulesFailedBy(candidate, context, weights);
            if (overrides[id].Contains(MatchExclusionReasons.ScheduleConflict))
            {
                return Results.Problem(statusCode: 409, detail: MatchExclusionReasons.ScheduleConflict);
            }
        }

        var now = DateTime.UtcNow;
        var existing = await LatestPoolAsync(db, request.RequestId, slotId, ct);
        AssignmentSlot? cycleSlot = slotId is null
            ? null
            : await db.AssignmentSlots.SingleAsync(s => s.SlotId == slotId, ct);
        SlotCycle? cycle = cycleSlot is null
            ? null
            : await OfferService.LatestCycleAsync(db, cycleSlot.SlotId, ct);
        if (cycleSlot is not null && !cycleSlot.Exhausted
            && (existing is null || existing.Status == "decided"))
        {
            // J-19 re-routes an EXHAUSTED slot. A slot with a live offer, a
            // confirmed trainer, or no exhaustion yet has nothing to re-route.
            return Results.Problem(statusCode: 409, detail: "slot-not-exhausted");
        }
        if (existing is not null && existing.Status == "decided")
        {
            // J-19/F2/AC-3 — a decided pool is history, not a wall: an
            // exhausted slot takes a NEW pool, as many times as it runs out —
            // and so does a request a slot came back to (`ReturnToMatchingAsync`).
            var returned = cycleSlot is null
                && request.Status == AssignmentRequestStatuses.Matching;
            if (!returned && (cycleSlot is null || !cycleSlot.Exhausted))
            {
                return Results.Problem(statusCode: 409, detail: "Already decided.");
            }
            existing = null;
        }
        var pool = new CandidatePool
        {
            PoolId = Guid.NewGuid(),
            RequestId = request.RequestId,
            SlotId = slotId,
            Status = "sent",
            Path = "manual",
            SentAt = now,
        };
        db.CandidatePools.Add(pool);
        if (cycleSlot is not null)
        {
            if (cycle is null || cycle.Status == SlotCycleStatuses.Decided)
            {
                // A slot re-routed before cycles were recorded, or re-routed by
                // staff ahead of exhaustion — the cycle is opened here.
                cycle = new SlotCycle
                {
                    CycleId = Guid.NewGuid(),
                    SlotId = cycleSlot.SlotId,
                    CycleNumber = (cycle?.CycleNumber ?? 0) + 1,
                    Status = SlotCycleStatuses.AwaitingApproval,
                    CreatedAt = now,
                };
                db.SlotCycles.Add(cycle);
            }
            cycle.Status = SlotCycleStatuses.AwaitingApproval;
            cycle.PoolId = pool.PoolId;
        }
        if (existing is not null && !string.Equals(existing.Path, "named", StringComparison.Ordinal))
        {
            // An undecided pool is REPLACED by the one sent now — unless it is
            // the NAMED pool. `DEF-03`: a partially named request keeps an
            // `open` named pool holding approvals the requesting party already
            // gave by naming those people. Removing it cascaded their
            // `POOL_MEMBER` rows away and silently un-nominated them.
            db.CandidatePools.Remove(existing);
        }

        var prices = await PricesAsync(db, ct);
        foreach (var trainerId in ids)
        {
            var price = prices.GetValueOrDefault(trainerId);
            db.PoolMembers.Add(new PoolMember
            {
                PoolMemberId = Guid.NewGuid(),
                PoolId = pool.PoolId,
                TrainerId = trainerId,
                PriceInClass = price?.InClass,
                PriceOnline = price?.Online,
                Currency = price?.Currency ?? "SAR",
                Decision = "pending",
                OverrideReasons = overrides[trainerId].Count > 0
                    ? JsonSerializer.Serialize(overrides[trainerId], WireJson)
                    : null,
            });
        }

        request.Status = AssignmentRequestStatuses.Nominated;
        // P-372 E-039 — the requesting coordinator has candidates to approve.
        await dispatcher.RaiseAsync(
            "EV-0509",
            new NotificationEventContext(
                SourceEntityId: request.RequestId,
                ActingStaffUserId: request.CreatedBy),
            new Dictionary<string, string> { ["referenceNumber"] = request.Reference ?? string.Empty },
            ct);
        await db.SaveChangesAsync(ct);
        return Results.Ok(await PoolWireAsync(db, request, slotId, ct));
    }

    private static async Task<IResult> DecidePoolAsync(
        string requestId, int? slotNumber, PoolDecisionInputWire input, ExpertHubDbContext db,
        NotificationDispatcher dispatcher, CancellationToken ct)
    {
        var request = await FindAsync(requestId, db, ct);
        if (request is null)
        {
            return Results.Problem(statusCode: 404, detail: "Assignment request not found.");
        }
        Guid? slotId = null;
        if (slotNumber is { } number)
        {
            var found = await FindSlotAsync(requestId, number, db, ct);
            if (found is null)
            {
                return Results.Problem(statusCode: 404, detail: "Slot not found.");
            }
            slotId = found.Value.Slot.SlotId;
        }
        var pool = await LatestPoolAsync(db, request.RequestId, slotId, ct);
        if (pool is null || pool.Status != "sent")
        {
            return Results.Problem(statusCode: 409, detail: "No pool awaits a decision.");
        }
        var members = await db.PoolMembers
            .Where(m => m.PoolId == pool.PoolId)
            .ToListAsync(ct);
        var now = DateTime.UtcNow;

        // The claim: one decision per pool. Two submits both read `sent` and
        // each opened an offer for the slot; the second now finds it decided.
        // A 400 below rolls back when the transaction is disposed uncommitted.
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var claimed = await db.CandidatePools
            .Where(p => p.PoolId == pool.PoolId && p.Status == "sent")
            .ExecuteUpdateAsync(set => set.SetProperty(p => p.Status, "decided"), ct);
        if (claimed == 0)
        {
            return Results.Problem(statusCode: 409, detail: "No pool awaits a decision.");
        }

        // F4/AC-1 — a decision PER candidate. Anyone the requesting party did
        // not name stays `pending`; there is no group verdict to apply.
        foreach (var decision in input.Decisions ?? [])
        {
            if (!Guid.TryParse(decision.TrainerId, out var trainerId))
            {
                continue;
            }
            var member = members.FirstOrDefault(m => m.TrainerId == trainerId);
            if (member is null || decision.Decision is not ("approved" or "rejected"))
            {
                continue;
            }
            member.Decision = decision.Decision;
            member.PreferenceRank = decision.Decision == "approved" ? decision.PreferenceRank : null;
            member.DecidedAt = now;
        }

        // The canonical ranking. The requesting party's order was silently
        // dropped while only `preferenceRank` was read — every live decision
        // reached the offer logic unranked.
        if (input.PreferenceOrder is { } order)
        {
            var approvedIds = members.Where(m => m.Decision == "approved").Select(m => m.TrainerId).ToList();
            var ordered = order.Select(id => Guid.TryParse(id, out var parsed) ? parsed : Guid.Empty).ToList();
            if (ordered.Count != approvedIds.Count
                || ordered.Distinct().Count() != ordered.Count
                || !ordered.All(approvedIds.Contains))
            {
                return Results.Problem(statusCode: 400, detail: "preference-order-invalid");
            }
            foreach (var member in members.Where(m => m.Decision == "approved"))
            {
                member.PreferenceRank = ordered.IndexOf(member.TrainerId) + 1;
            }
        }

        var approved = members
            .Where(m => m.Decision == "approved")
            .OrderBy(m => m.PreferenceRank ?? int.MaxValue)
            .ToList();
        if (approved.Count == 0 && members.Any(m => m.Decision == "pending"))
        {
            // Nothing approved AND not everyone decided: an incomplete answer.
            return Results.Problem(statusCode: 400, detail: "no-approved-candidate");
        }
        // J-17/F3/AC-6 — rejecting EVERY candidate is a decision, not a
        // validation failure: the pool is decided, the slots run out, and
        // re-routing (J-19) opens a new cycle for each.
        pool.Status = "decided";
        if (slotId is { } decidedSlotId
            && await OfferService.LatestCycleAsync(db, decidedSlotId, ct) is { } openCycle
            && openCycle.Status != SlotCycleStatuses.Decided)
        {
            openCycle.Status = SlotCycleStatuses.Decided;
            openCycle.PoolId = pool.PoolId;
        }

        // J-18/F1/AC-1 — the SYSTEM creates the offer for the top-ranked
        // candidate. Nobody sends it, which is why no endpoint can.
        var slots = slotId is null
            ? await db.AssignmentSlots
                .Where(s => s.RequestId == request.RequestId && s.ConfirmedEngagementId == null)
                .OrderBy(s => s.SlotNumber)
                .ToListAsync(ct)
            : [await db.AssignmentSlots.SingleAsync(s => s.SlotId == slotId, ct)];
        foreach (var slot in slots)
        {
            // A new decision starts a new set: the slot is no longer exhausted
            // until that set, too, runs out.
            slot.Exhausted = false;
        }
        await OfferService.OpenNextOffersAsync(db, dispatcher, request, slots, approved, now, ct);
        foreach (var slot in slots.Where(s => s.Exhausted))
        {
            await OfferService.RaiseAsync(dispatcher, db, "EV-0504", slot, ct);
        }

        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return Results.Ok(await PoolWireAsync(db, request, slotId, ct));
    }

    /* ── shared reads ──────────────────────────────────────────────────────── */

    internal static readonly JsonSerializerOptions WireJson = new(JsonSerializerDefaults.Web);

    /// <summary>
    /// `P-351` — the centres a caller may see, or null when unrestricted. A
    /// holder whose widest scope on J-16/J-17's two features is `centre` (the
    /// centre coordinator, M08) sees only the requests of the centre(s) their
    /// role carries; any `all` grant lifts it. A coordinator with no centre
    /// sees nothing — fail closed.
    /// </summary>
    internal static async Task<HashSet<Guid>?> CentreScopeAsync(
        HttpContext http, ExpertHubDbContext db, CancellationToken ct)
    {
        var actor = await ActorResolution.ResolveActorAsync(http, db, ct);
        var raise = await FeatureAuthorization.WidestScopeAsync(db, actor.UserId, "F-0501", ct);
        var match = await FeatureAuthorization.WidestScopeAsync(db, actor.UserId, "F-0503", ct);
        if (raise == DataScope.All || match == DataScope.All
            || (raise != DataScope.Centre && match != DataScope.Centre))
        {
            return null;
        }
        return [.. await db.UserRoles
            .Where(ur => ur.UserId == actor.UserId && ur.ScopeRef != null)
            .Select(ur => ur.ScopeRef!.Value)
            .ToListAsync(ct)];
    }

    /// <summary>
    /// `P-351` — on any route carrying a `{requestId}`: another centre's
    /// request does not exist for a centre-scoped caller (404, not 403, so its
    /// existence does not leak). Shared with the slots read in
    /// <c>EngagementEndpoints</c>, which lives on another group.
    /// </summary>
    internal static async ValueTask<object?> CentreScopeFilterAsync(
        EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        var http = context.HttpContext;
        if (http.Request.RouteValues.TryGetValue("requestId", out var raw)
            && raw is string requestId)
        {
            var db = http.RequestServices.GetRequiredService<ExpertHubDbContext>();
            var centres = await CentreScopeAsync(http, db, http.RequestAborted);
            var request = centres is null ? null : await FindAsync(requestId, db, http.RequestAborted);
            if (request is not null && !InCentres(request, centres!))
            {
                return Results.Problem(statusCode: 404, detail: "Assignment request not found.");
            }
        }
        return await next(context);
    }

    /// <summary>
    /// UAT `BUG-041` — the requesting party (`F-0504`) reviews each nominated
    /// candidate's full profile before approving or rejecting them (J-17/F3/
    /// AC-2). Without the trainer database's `F-0402`, they may open a profile
    /// only of someone nominated to a request they can see — never browse.
    /// </summary>
    internal static async Task<bool> IsNominatedToVisibleRequestAsync(
        HttpContext http, ExpertHubDbContext db, Guid trainerId, CancellationToken ct)
    {
        var requestIds = await (
            from member in db.PoolMembers
            join pool in db.CandidatePools on member.PoolId equals pool.PoolId
            where member.TrainerId == trainerId
            select pool.RequestId).Distinct().ToListAsync(ct);
        if (requestIds.Count == 0)
        {
            return false;
        }
        var centres = await CentreScopeAsync(http, db, ct);
        var requests = await db.AssignmentRequests
            .Where(r => requestIds.Contains(r.RequestId))
            .ToListAsync(ct);
        return requests.Any(r => centres is null || InCentres(r, centres));
    }

    private static bool InCentres(AssignmentRequest request, HashSet<Guid> centres) =>
        Guid.TryParse(request.CentreId, out var centre) && centres.Contains(centre);

    private static async Task<AssignmentRequest?> FindAsync(
        string requestId, ExpertHubDbContext db, CancellationToken ct) =>
        Guid.TryParse(requestId, out var id)
            ? await db.AssignmentRequests.FirstOrDefaultAsync(r => r.RequestId == id, ct)
            : null;

    private static async Task<(AssignmentRequest Request, AssignmentSlot Slot)?> FindSlotAsync(
        string requestId, int slotNumber, ExpertHubDbContext db, CancellationToken ct)
    {
        var request = await FindAsync(requestId, db, ct);
        if (request is null)
        {
            return null;
        }
        var slot = await db.AssignmentSlots.FirstOrDefaultAsync(
            s => s.RequestId == request.RequestId && s.SlotNumber == slotNumber, ct);
        return slot is null ? null : (request, slot);
    }

    internal static MatchingContext ContextFor(AssignmentRequest request)
    {
        var form = JsonSerializer.Deserialize<CreateRequestInputWire>(
            request.FormValues, WireJson);
        return new MatchingContext(
            request.ServiceType,
            form?.SpecializationDomain,
            form?.Language,
            form?.DeliveryMechanism,
            form?.City,
            ParseDate(form?.DateFrom),
            ParseDate(form?.DateTo));
    }

    private static DateTime? ParseDate(string? value) =>
        DateTime.TryParse(value, CultureInfo.InvariantCulture,
            DateTimeStyles.RoundtripKind, out var parsed) ? parsed : null;

    internal static async Task<List<MatchingCandidateInput>> CandidateInputsAsync(
        ExpertHubDbContext db, CancellationToken ct)
    {
        var profiles = await (
            from profile in db.TrainerProfiles
            join user in db.Users on profile.UserId equals user.UserId
            select new { profile, user.FullNameAr }).ToListAsync(ct);
        var services = await db.TrainerServices.ToListAsync(ct);
        var values = await db.TrainerFieldValues.ToListAsync(ct);
        // `D-24` / J-13 — the agreement decides whether a file is active, idle,
        // suspended or expired; the column written at accreditation goes stale.
        var now = DateTime.UtcNow;
        var agreements = await TrainerProfileService.GoverningAgreementsAsync(
            db, [.. profiles.Select(p => p.profile.ApplicationId)], ct);
        var lastCompleted = await TrainerProfileService.LastCompletedEngagementsAsync(
            db, [.. profiles.Select(p => p.profile.TrainerId)], now, ct);
        var ratings = await db.TrainerRatings.Where(r => r.Scope == "overall").ToListAsync(ct);
        var engagements = await (
            from engagement in db.Engagements
            join slot in db.AssignmentSlots on engagement.SlotId equals slot.SlotId
            join request in db.AssignmentRequests on slot.RequestId equals request.RequestId
            where engagement.Status != EngagementStatuses.Withdrawn
                && engagement.Status != EngagementStatuses.Cancelled
            select new { engagement.TrainerId, request.FormValues }).ToListAsync(ct);

        return [.. profiles.Select(row =>
        {
            JsonElement? Raw(string code) => values
                .FirstOrDefault(v => v.TrainerId == row.profile.TrainerId && v.FieldCode == code)
                ?.Value is { } raw
                    ? JsonSerializer.Deserialize<JsonElement>(raw)
                    : null;
            string? Value(string code) =>
                Raw(code) is { ValueKind: JsonValueKind.String } e ? e.GetString() : null;

            var booked = engagements
                .Where(e => e.TrainerId == row.profile.TrainerId)
                .Select(e => JsonSerializer.Deserialize<CreateRequestInputWire>(e.FormValues, WireJson))
                .Select(f => (From: ParseDate(f?.DateFrom), To: ParseDate(f?.DateTo)))
                .Where(d => d.From is not null && d.To is not null)
                .Select(d => (d.From!.Value, d.To!.Value))
                .ToList();

            return new MatchingCandidateInput(
                row.profile.TrainerId,
                row.FullNameAr,
                TrainerProfileService.FileStatus(
                    row.profile,
                    agreements.GetValueOrDefault(row.profile.ApplicationId),
                    now,
                    lastCompleted.TryGetValue(row.profile.TrainerId, out var end) ? end : null),
                [.. services.Where(s => s.TrainerId == row.profile.TrainerId).Select(s => s.Service)],
                Value("domain"),
                // BUG-005 — FAST city codes (`P-385`) or the free text an
                // earlier form version took, each city in both languages.
                InPersonCities.ForMatching(Raw(InPersonCities.FieldCode)),
                // The workbook's own fields: the languages and delivery modes
                // the trainer declared on their application.
                [.. Split(Value("trainingLanguages"))],
                [.. Split(Value("preferredDeliveryMode"))],
                ratings.FirstOrDefault(r => r.TrainerId == row.profile.TrainerId)?.CalculatedValue,
                booked);
        })];
    }

    private static string[] Split(string? value) =>
        string.IsNullOrWhiteSpace(value)
            ? []
            : value.Split(['،', ','], StringSplitOptions.RemoveEmptyEntries
                | StringSplitOptions.TrimEntries);


    private static async Task<Dictionary<Guid, string>> TrainerNamesAsync(
        ExpertHubDbContext db, CancellationToken ct) =>
        await (from profile in db.TrainerProfiles
               join user in db.Users on profile.UserId equals user.UserId
               select new { profile.TrainerId, user.FullNameAr })
            .ToDictionaryAsync(x => x.TrainerId, x => x.FullNameAr, ct);

    /// <summary>
    /// The prices beside each candidate — «sourced from their active
    /// agreement» (F3/AC-2, `BR-0515`).
    /// ⚠️ The agreement's own field map (`DM-GAP-16`) carries no price rows,
    /// so there is nothing to read: the figures serve NULL and the reference
    /// names the agreement they would come from. A fabricated price is the
    /// one number nobody should ever invent.
    /// </summary>
    /// <summary>Why the matching rules would not put this person forward for
    /// this request: not accredited for the service, or the exclusionary rows.
    /// Empty when they would.</summary>
    private static IReadOnlyList<string> RulesFailedBy(
        MatchingCandidateInput candidate, MatchingContext context,
        IReadOnlyDictionary<string, decimal> weights) =>
        [.. MatchingEngine.IsInCategory(context, candidate) ? [] : new[] { NotAccreditedReason },
            .. MatchingEngine.Exclusions(context, candidate)];

    private static async Task<Dictionary<Guid, CandidatePriceWire>> PricesAsync(
        ExpertHubDbContext db, CancellationToken ct)
    {
        var rows = await (
            from profile in db.TrainerProfiles
            join agreement in db.Agreements on profile.UserId equals agreement.TrainerUserId
            where agreement.Status == AgreementStatuses.Active
            select new { profile.TrainerId, agreement.Reference }).ToListAsync(ct);
        return rows.ToDictionary(
            r => r.TrainerId,
            r => new CandidatePriceWire(null, null, "SAR", r.Reference));
    }

    private static MatchCandidateWire CandidateWire(
        RankedCandidate ranked,
        Dictionary<Guid, string> names,
        Dictionary<Guid, CandidatePriceWire> prices,
        Dictionary<Guid, string> previous) =>
        new(
            ranked.TrainerId.ToString(),
            names.GetValueOrDefault(ranked.TrainerId, string.Empty),
            TrainerClassifications.PendingRulesPlaceholder,
            EvaluationOverall: null,
            [.. ranked.Scores.Select(s => new WeightedScoreWire(
                s.Criterion, s.RawScore, s.Weight, s.Weighted))],
            ranked.TotalScore,
            // ⚠️ No price rows exist on the agreement template (`DM-GAP-16`),
            // so the figures are null and only the SOURCE is named. A
            // fabricated price is the one number nobody should invent.
            prices.GetValueOrDefault(
                ranked.TrainerId, new CandidatePriceWire(null, null, "SAR", string.Empty)),
            previous.GetValueOrDefault(ranked.TrainerId));

    /// <summary>
    /// UAT `BUG-081` — who the centre or client named on the request, in the
    /// order named, from the stored form (the single legacy value included).
    /// </summary>
    private static async Task<IReadOnlyList<RequestedNomineeWire>> RequestedNomineesAsync(
        ExpertHubDbContext db, AssignmentRequest request, CancellationToken ct)
    {
        var form = JsonSerializer.Deserialize<CreateRequestInputWire>(request.FormValues, WireJson);
        var ids = (form?.SpecificNominees ?? [])
            .Concat(form?.SpecificNominee is { Length: > 0 } legacy ? [legacy] : [])
            .Select(id => Guid.TryParse(id, out var parsed) ? parsed : Guid.Empty)
            .Where(id => id != Guid.Empty)
            .Distinct()
            .ToList();
        if (ids.Count == 0)
        {
            return [];
        }
        var names = await TrainerNamesAsync(db, ct);
        return [.. ids.Select(id => new RequestedNomineeWire(
            id.ToString(), names.GetValueOrDefault(id, string.Empty)))];
    }

    /// <summary>
    /// UAT `BUG-074` — who was already offered THIS request (any of its slots)
    /// and did not take it: <c>rejected</c> or <c>expired</c>, from their most
    /// recent such offer. Read from the offers themselves, so the page states
    /// it beside the name instead of only in the slot history at the foot.
    /// </summary>
    private static async Task<Dictionary<Guid, string>> PreviousOffersAsync(
        ExpertHubDbContext db, Guid requestId, CancellationToken ct)
    {
        var rows = await (
            from offer in db.AssignmentOffers
            join slot in db.AssignmentSlots on offer.SlotId equals slot.SlotId
            where slot.RequestId == requestId
                && (offer.Status == OfferStatuses.Rejected || offer.Status == OfferStatuses.Expired)
            select new { offer.TrainerId, offer.Status, offer.SentAt })
            .AsNoTracking()
            .ToListAsync(ct);
        return rows
            .GroupBy(r => r.TrainerId)
            .ToDictionary(
                g => g.Key,
                g => g.OrderByDescending(r => r.SentAt).First().Status == OfferStatuses.Rejected
                    ? "rejected"
                    : "expired");
    }

    /// <summary>The request's (or one slot's) most recent pool — a re-routed
    /// slot keeps every earlier cycle's pool as history.</summary>
    private static async Task<CandidatePool?> LatestPoolAsync(
        ExpertHubDbContext db, Guid requestId, Guid? slotId, CancellationToken ct) =>
        await db.CandidatePools
            .Where(p => p.RequestId == requestId && p.SlotId == slotId)
            .OrderByDescending(p => p.SentAt)
            .FirstOrDefaultAsync(ct);

    private static async Task<MatchingViewerWire> ViewerAsync(
        HttpContext http, ExpertHubDbContext db, CancellationToken ct)
    {
        var actor = await ActorResolution.ResolveActorAsync(http, db, ct);
        return new MatchingViewerWire(
            CanMatch: await FeatureAuthorization.HasFeatureAsync(db, actor.UserId, "F-0503", ct),
            CanApprove: await FeatureAuthorization.HasFeatureAsync(db, actor.UserId, "F-0504", ct));
    }

    private static async Task<CandidatePoolWire> PoolWireAsync(
        ExpertHubDbContext db, AssignmentRequest request, Guid? slotId, CancellationToken ct)
    {
        var pool = await LatestPoolAsync(db, request.RequestId, slotId, ct);
        if (pool is null)
        {
            return new CandidatePoolWire(
                "not-built", [], null,
                slotId is null ? Math.Max(1, await OpenSlotCountAsync(db, request.RequestId, ct)) : 1);
        }
        // A slot came back to matching after this pool was decided: a new
        // pool is due for the open slots, so the page builds again.
        if (slotId is null && pool.Status == "decided"
            && request.Status == AssignmentRequestStatuses.Matching)
        {
            return new CandidatePoolWire(
                "not-built", [], null,
                Math.Max(1, await OpenSlotCountAsync(db, request.RequestId, ct)),
                ReturnedToMatching: true);
        }
        var members = await db.PoolMembers
            .Where(m => m.PoolId == pool.PoolId)
            .ToListAsync(ct);
        var names = await TrainerNamesAsync(db, ct);
        var status = pool.Status == "sent" ? "sent" : pool.Status == "decided" ? "decided" : "not-built";
        // How many people THIS pool is for: a named pool names one per slot, a
        // matched one carries three per slot, and one still being built is
        // for the slots left open.
        var headcount = slotId is not null ? 1
            : status == "not-built" ? Math.Max(1, await OpenSlotCountAsync(db, request.RequestId, ct))
            : pool.Path == "named" ? members.Count
            : Math.Max(1, members.Count / Matching.CandidatesPerSlot);
        // P-395 — where «إعادة المطابقة» goes: the request's slots that ran out.
        IReadOnlyList<int> reRoutingSlots = slotId is null && status == "decided"
            ? await db.AssignmentSlots
                .Where(s => s.RequestId == request.RequestId
                    && s.Exhausted && s.ConfirmedEngagementId == null)
                .OrderBy(s => s.SlotNumber)
                .Select(s => s.SlotNumber)
                .ToListAsync(ct)
            : [];
        return new CandidatePoolWire(
            status,
            [.. members.Select(m => new PoolMemberWire(
                m.TrainerId.ToString(),
                names.GetValueOrDefault(m.TrainerId, string.Empty),
                new CandidatePriceWire(m.PriceInClass, m.PriceOnline, m.Currency, string.Empty),
                m.Decision,
                m.PreferenceRank,
                m.OverrideReasons is null
                    ? []
                    : JsonSerializer.Deserialize<string[]>(m.OverrideReasons, WireJson) ?? []))],
            pool.SentAt is { } sentAt ? ApplicationEndpoints.Iso(sentAt) : null,
            headcount,
            ReRoutingSlots: reRoutingSlots);
    }

    /// <summary>
    /// The slots still waiting for a person: no confirmed engagement and no
    /// offer awaiting an answer.
    /// </summary>
    private static async Task<int> OpenSlotCountAsync(
        ExpertHubDbContext db, Guid requestId, CancellationToken ct) =>
        await db.AssignmentSlots.CountAsync(
            s => s.RequestId == requestId
                && s.ConfirmedEngagementId == null
                && !db.AssignmentOffers.Any(
                    o => o.SlotId == s.SlotId && o.Status == OfferStatuses.AwaitingResponse),
            ct);

    private static async Task<List<(AssignmentRequest Request, RequestSummaryWire Summary)>>
        LoadRequestsAsync(ExpertHubDbContext db, CancellationToken ct)
    {
        var rows = await (
            from request in db.AssignmentRequests
            join user in db.Users on request.CreatedBy equals user.UserId
            orderby request.CreatedAt descending
            select new { request, user.FullNameAr }).ToListAsync(ct);
        return [.. rows.Select(r => (r.request, SummaryOf(r.request, r.FullNameAr)))];
    }

    private static async Task<RequestSummaryWire> SummaryAsync(
        ExpertHubDbContext db, AssignmentRequest request, CancellationToken ct)
    {
        var creator = await db.Users.SingleAsync(u => u.UserId == request.CreatedBy, ct);
        return SummaryOf(request, creator.FullNameAr);
    }

    private static RequestSummaryWire SummaryOf(AssignmentRequest request, string creatorName)
    {
        var form = JsonSerializer.Deserialize<CreateRequestInputWire>(request.FormValues, WireJson);
        return new RequestSummaryWire(
            request.RequestId.ToString(),
            request.Reference,
            request.ServiceType,
            string.IsNullOrWhiteSpace(form?.ProgramName)
                ? null
                : new LocalizedTextWire(form.ProgramName, form.ProgramName),
            request.RequiredHeadcount,
            request.Status,
            ApplicationEndpoints.Iso(request.CreatedAt),
            creatorName);
    }

    private static async Task<string> NextReferenceAsync(
        ExpertHubDbContext db, DateTime nowUtc, CancellationToken ct)
    {
        var prefix = string.Create(CultureInfo.InvariantCulture, $"ASR-{nowUtc.Year}-");
        var last = await db.AssignmentRequests
            .Where(r => r.Reference.StartsWith(prefix))
            .OrderByDescending(r => r.Reference)
            .Select(r => r.Reference)
            .FirstOrDefaultAsync(ct);
        return await ReferenceNumbers.NextAsync(db, prefix, last, digits: 4, ct);
    }
}
