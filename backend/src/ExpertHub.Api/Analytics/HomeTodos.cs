using ExpertHub.Api.Applications;
using ExpertHub.Api.Assignments;
using ExpertHub.Api.Interviews;
using ExpertHub.Core.Domain;
using ExpertHub.Infrastructure.Applications;
using ExpertHub.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace ExpertHub.Api.Analytics;

/// <summary>
/// One item of the portal home's «بانتظارك» list (`TR-Home-v2`, P-395): a thing
/// the ball is in the trainer's court for.
/// </summary>
/// <remarks>
/// <c>Kind</c> — one of <see cref="HomeTodoKinds"/>. <c>TargetId</c> is what the
/// item's page is keyed by: the application for an agreement, an interview or a
/// draft; the submission for material; the offer for an offer.
/// <c>Reference</c> — the application reference, or the assignment request's for
/// an offer or material. <c>Sla</c> — the offer's response window, the same
/// countdown `GET v1/me/assignment-offers` serves. <c>Status</c> — material only:
/// `awaiting_upload` or `changes_requested`.
/// </remarks>
internal sealed record HomeTodoWire(
    string Kind,
    string TargetId,
    string? Reference,
    string? ProgramName,
    int? SlotNumber,
    IReadOnlyList<string> Services,
    string? Status,
    SlaWire? Sla,
    string? UpdatedAt);

/// <summary>The kinds of item on the home to-do list, in the order shown.</summary>
internal static class HomeTodoKinds
{
    /// <summary>An assignment offer awaiting the trainer's answer.</summary>
    public const string Offer = "offer";

    /// <summary>An agreement sent to the applicant for their decision.</summary>
    public const string Agreement = "agreement";

    /// <summary>Interview times proposed, none picked.</summary>
    public const string Interview = "interview";

    /// <summary>Training material awaiting upload or re-upload.</summary>
    public const string Material = "material";

    /// <summary>A self-service application draft not yet submitted.</summary>
    public const string Draft = "draft";
}

/// <summary>
/// Reads the to-do items from the same tables, and under the same ownership,
/// as the endpoints the items link to: offers and material by the caller's own
/// trainer id (`EngagementEndpoints`), agreements, interviews and drafts by the
/// caller's own applications (`ApplicationEndpoints`). Nothing is derived in the
/// browser and nothing here is stored.
/// </summary>
internal static class HomeTodos
{
    /// <summary>The caller's open items, offers first.</summary>
    /// <param name="db">The context.</param>
    /// <param name="userId">The caller.</param>
    /// <param name="trainerId">The caller's trainer file, when they have one.</param>
    /// <param name="interviewLength">How long an interview lasts.</param>
    /// <param name="ct">Cancellation.</param>
    /// <returns>The items, grouped by kind in <see cref="HomeTodoKinds"/> order.</returns>
    public static async Task<IReadOnlyList<HomeTodoWire>> ForAsync(
        ExpertHubDbContext db, Guid userId, Guid? trainerId, TimeSpan interviewLength,
        CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var items = new List<HomeTodoWire>();
        if (trainerId is { } trainer)
        {
            items.AddRange(await OffersAsync(db, trainer, now, ct));
        }

        var mine = await db.Applications.AsNoTracking()
            .Where(a => a.ApplicantUserId == userId)
            .Select(a => new { a.ApplicationId, a.Reference, a.Status, a.Origin, a.UpdatedAt })
            .ToListAsync(ct);
        var ids = mine.Select(a => a.ApplicationId).ToList();
        var services = (await db.ApplicationServices.AsNoTracking()
                .Where(s => ids.Contains(s.ApplicationId))
                .Select(s => new { s.ApplicationId, s.Service })
                .ToListAsync(ct))
            .GroupBy(s => s.ApplicationId)
            .ToDictionary(g => g.Key, g => (IReadOnlyList<string>)[.. g.Select(s => s.Service)]);
        IReadOnlyList<string> ServicesOf(Guid id) => services.GetValueOrDefault(id) ?? [];

        // J-11/F1 — the same row and state `agreement-decision` accepts.
        var awaitingDecision = await db.Agreements.AsNoTracking()
            .Where(a => ids.Contains(a.ApplicationId) && a.Status == AgreementStatuses.SentToApplicant)
            .OrderBy(a => a.SentToApplicantAt)
            .Select(a => a.ApplicationId)
            .ToListAsync(ct);
        items.AddRange(awaitingDecision.Select(id => new HomeTodoWire(
            HomeTodoKinds.Agreement, id.ToString(),
            mine.First(a => a.ApplicationId == id).Reference, null, null, ServicesOf(id),
            null, null, null)));

        items.AddRange((await InterviewsAwaitingSelectionAsync(
                db, [.. mine.Where(a => ApplicationStatuses.Undecided.Contains(a.Status))
                    .Select(a => a.ApplicationId)], interviewLength, now, ct))
            .Select(id => new HomeTodoWire(
                HomeTodoKinds.Interview, id.ToString(),
                mine.First(a => a.ApplicationId == id).Reference, null, null, ServicesOf(id),
                null, null, null)));

        if (trainerId is { } owner)
        {
            items.AddRange(await MaterialAsync(db, owner, ct));
        }

        // Only the self-service draft: it is the one `/applications/new`
        // resumes. A staff nomination's draft is the staff member's to finish.
        items.AddRange(mine
            .Where(a => a.Status == ApplicationStatuses.Draft && a.Origin == ApplicationOrigins.SelfService)
            .OrderByDescending(a => a.UpdatedAt)
            .Select(a => new HomeTodoWire(
                HomeTodoKinds.Draft, a.ApplicationId.ToString(), a.Reference, null, null,
                ServicesOf(a.ApplicationId), null, null, ApplicationEndpoints.Iso(a.UpdatedAt))));
        return items;
    }

    /// <summary>F2 — offers still awaiting this trainer, inside their window.</summary>
    private static async Task<IEnumerable<HomeTodoWire>> OffersAsync(
        ExpertHubDbContext db, Guid trainerId, DateTime now, CancellationToken ct)
    {
        var rows = await (
            from offer in db.AssignmentOffers.AsNoTracking()
            join slot in db.AssignmentSlots on offer.SlotId equals slot.SlotId
            join request in db.AssignmentRequests on slot.RequestId equals request.RequestId
            where offer.TrainerId == trainerId
                && offer.Status == OfferStatuses.AwaitingResponse
                // A lapsed offer the sweep has not reached yet cannot be answered.
                && (offer.ResponseDueAt == null || offer.ResponseDueAt > now)
            orderby offer.ResponseDueAt
            select new { offer, slot.SlotNumber, request }).ToListAsync(ct);
        return rows.Select(row =>
        {
            SlaWire? sla = null;
            if (row.offer.ResponseDueAt is { } due)
            {
                var (state, daysRemaining) = BusinessCalendar.Countdown(due, now);
                sla = new SlaWire("SLA-0501", state, ApplicationEndpoints.Iso(due), daysRemaining);
            }
            return new HomeTodoWire(
                HomeTodoKinds.Offer, row.offer.OfferId.ToString(), row.request.Reference,
                EngagementEndpoints.FormOf(row.request)?.ProgramName, row.SlotNumber, [],
                null, sla, null);
        });
    }

    /// <summary>
    /// J-20 — material the trainer can upload now (the upload endpoint's own
    /// rule), on an engagement that has not ended: a withdrawn or cancelled
    /// engagement owes nobody its material.
    /// </summary>
    private static async Task<IEnumerable<HomeTodoWire>> MaterialAsync(
        ExpertHubDbContext db, Guid trainerId, CancellationToken ct)
    {
        var rows = await (
            from submission in db.MaterialSubmissions.AsNoTracking()
            join engagement in db.Engagements on submission.EngagementId equals engagement.EngagementId
            join slot in db.AssignmentSlots on engagement.SlotId equals slot.SlotId
            join request in db.AssignmentRequests on slot.RequestId equals request.RequestId
            where engagement.TrainerId == trainerId
                && engagement.Status != EngagementStatuses.Withdrawn
                && engagement.Status != EngagementStatuses.Cancelled
                && (submission.Status == SubmissionStatuses.AwaitingUpload
                    || submission.Status == SubmissionStatuses.ChangesRequested)
            orderby submission.OpenedAt
            select new { submission, slot.SlotNumber, request }).ToListAsync(ct);
        return rows.Select(row => new HomeTodoWire(
            HomeTodoKinds.Material, row.submission.SubmissionId.ToString(), row.request.Reference,
            EngagementEndpoints.FormOf(row.request)?.ProgramName, row.SlotNumber, [],
            row.submission.Status, null, null));
    }

    /// <summary>
    /// J-06 — times proposed and none picked, as the applicant's own phase
    /// reads it (`ApplicantPhaseOf`), so the home and the application page
    /// agree. A pending reschedule is not the applicant's move.
    /// </summary>
    private static async Task<List<Guid>> InterviewsAwaitingSelectionAsync(
        ExpertHubDbContext db, List<Guid> undecided, TimeSpan length, DateTime now, CancellationToken ct)
    {
        if (undecided.Count == 0)
        {
            return [];
        }
        var interviews = await db.Interviews.AsNoTracking()
            .Where(i => undecided.Contains(i.ApplicationId)
                && i.Status != InterviewStatuses.Completed
                && i.DecisionKind == null
                && i.RescheduleRequestedAt == null)
            .ToListAsync(ct);
        var interviewIds = interviews.Select(i => i.InterviewId).ToList();
        var slots = await db.InterviewSlots.AsNoTracking()
            .Where(s => interviewIds.Contains(s.InterviewId) && !s.IsSuperseded)
            .ToListAsync(ct);
        return [.. interviews
            .Where(i => InterviewEndpoints.ApplicantPhaseOf(
                    i, [.. slots.Where(s => s.InterviewId == i.InterviewId)], length, now)
                    == InterviewPhases.AwaitingSelection
                // Something to pick: at least one proposed time still ahead.
                && slots.Any(s => s.InterviewId == i.InterviewId && s.StartsAt > now))
            .Select(i => i.ApplicationId)];
    }
}
