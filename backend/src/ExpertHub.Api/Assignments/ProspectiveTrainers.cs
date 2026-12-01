using ExpertHub.Api.Applications;
using ExpertHub.Api.Auth;
using ExpertHub.Core.Domain;
using ExpertHub.Infrastructure.Notifications;
using ExpertHub.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace ExpertHub.Api.Assignments;

/// <summary>UAT `BUG-080` — one new trainer named on the request by their CV.
/// At least one of <c>Email</c> and <c>Mobile</c>; <c>CvAttachmentId</c> is
/// the id `POST internal/attachments` (purpose <c>prospective-trainer-cv</c>)
/// returned to the same requester.</summary>
internal sealed record ProspectiveTrainerInputWire(
    string? FullName, string? Email, string? Mobile, string? CvAttachmentId);

/// <summary>The CV as the page links it.</summary>
internal sealed record ProspectiveCvWire(string FileName, string Url);

/// <summary>One referral, as the trainer-management team tracks it.</summary>
internal sealed record ProspectiveTrainerWire(
    string ProspectiveId, string FullName, string? Email, string? Mobile,
    ProspectiveCvWire Cv, string Status,
    string? LinkedUserId, string? LinkedUserName,
    string? ApplicationId, string? ApplicationReference, string? ApplicationStatus,
    string CreatedAt);

internal sealed record ProspectiveStatusInputWire(string? Status);

internal sealed record ProspectiveLinkInputWire(string? UserId);

/// <summary>
/// UAT `BUG-080` (owner CR 2026-11-11, reversing J-16/F5/AC-1) — the second way
/// to name a specific trainer: the CV of a NEW, not yet accredited trainer.
/// </summary>
/// <remarks>
/// <para>
/// The owner's rulings: the trainer-management team is notified (EV-0517) and
/// contacts the person ITSELF — nothing is sent to the referral's address. Once
/// the person has signed in, staff link them by user id (`P-350`) and nominate
/// them through the existing J-02 flow; the referral's status then follows the
/// application. The slot does not wait: it carries on through ordinary J-17
/// matching while the referral is tracked separately.
/// </para>
/// <para>
/// Feature gates are the existing ones: the requester creates referrals with
/// the request (`F-0501`) and both J-17 actors may read them; tracking them is
/// the matching staff's (`F-0503`). Nominating is J-02's own `F-0102`.
/// </para>
/// </remarks>
internal static class ProspectiveTrainers
{
    /// <summary>The attachments purpose for a referral's CV.</summary>
    internal const string CvPurpose = "prospective-trainer-cv";

    /// <summary>The event that tells the trainer-management team.</summary>
    internal const string ReferredEvent = "EV-0517";

    private static readonly string[] Field = ["prospectiveTrainers"];

    /// <summary>
    /// Checks the referrals sent with a new request. Returns the rows to add,
    /// or the Problem to answer with. Nothing is written.
    /// </summary>
    internal static async Task<(List<ProspectiveTrainer> Rows, IResult? Problem)> ValidateAsync(
        ExpertHubDbContext db, IReadOnlyList<ProspectiveTrainerInputWire>? inputs, Guid actorId,
        CancellationToken ct)
    {
        var rows = new List<ProspectiveTrainer>();
        foreach (var input in inputs ?? [])
        {
            var name = input.FullName?.Trim();
            var email = string.IsNullOrWhiteSpace(input.Email) ? null : input.Email.Trim();
            var mobile = string.IsNullOrWhiteSpace(input.Mobile) ? null : input.Mobile.Trim();
            if (string.IsNullOrEmpty(name) || (email is null && mobile is null)
                || !Guid.TryParse(input.CvAttachmentId, out var cvId))
            {
                return (rows, Refuse("required-field-missing"));
            }
            if (name.Length > 200 || email?.Length > 256 || mobile?.Length > 30
                || (email is not null && !email.Contains('@', StringComparison.Ordinal)))
            {
                return (rows, Refuse("invalid-field-value"));
            }
            // Only a CV this requester stored — never someone else's file by id.
            if (!await db.Attachments.AnyAsync(a => a.AttachmentId == cvId && a.UploadedBy == actorId, ct))
            {
                return (rows, Refuse("invalid-field-value"));
            }
            if (rows.Any(r => (email is not null && string.Equals(r.Email, email, StringComparison.OrdinalIgnoreCase))
                || (mobile is not null && r.Mobile == mobile)))
            {
                return (rows, Refuse("duplicate-prospective"));
            }
            rows.Add(new ProspectiveTrainer
            {
                ProspectiveId = Guid.NewGuid(),
                FullName = name,
                Email = email,
                Mobile = mobile,
                CvAttachmentId = cvId,
                Status = ProspectiveTrainerStatuses.New,
                CreatedBy = actorId,
            });
        }
        return (rows, null);
    }

    /// <summary>Adds the checked referrals to the new request and tells the
    /// team, in the request's own <c>SaveChanges</c>.</summary>
    internal static async Task AddAsync(
        ExpertHubDbContext db, NotificationDispatcher dispatcher, AssignmentRequest request,
        IReadOnlyList<ProspectiveTrainer> rows, DateTime now, CancellationToken ct)
    {
        foreach (var row in rows)
        {
            row.RequestId = request.RequestId;
            row.CreatedAt = now;
            row.UpdatedAt = now;
            db.ProspectiveTrainers.Add(row);
            await dispatcher.RaiseAsync(
                ReferredEvent,
                new NotificationEventContext(SourceEntityId: row.ProspectiveId, ActingStaffUserId: row.CreatedBy),
                new Dictionary<string, string>
                {
                    ["trainerName"] = row.FullName,
                    ["referenceNumber"] = request.Reference,
                },
                ct);
        }
    }

    internal static void MapProspectiveTrainerEndpoints(RouteGroupBuilder requests)
    {
        requests.MapGet("/{requestId}/prospective-trainers", async (
            string requestId, ExpertHubDbContext db, CancellationToken ct) =>
        {
            if (!Guid.TryParse(requestId, out var id)
                || !await db.AssignmentRequests.AnyAsync(r => r.RequestId == id, ct))
            {
                return Results.Problem(statusCode: 404, detail: "Assignment request not found.");
            }
            return Results.Ok(await ListAsync(db, id, ct));
        })
            .WithName("ProspectiveTrainers")
            .RequireAnyFeature("F-0501", "F-0503");

        requests.MapPost("/{requestId}/prospective-trainers/{prospectiveId}/status", async (
            string requestId, string prospectiveId, ProspectiveStatusInputWire input,
            ExpertHubDbContext db, CancellationToken ct) =>
        {
            string[] from = input.Status switch
            {
                ProspectiveTrainerStatuses.Contacted => [ProspectiveTrainerStatuses.New],
                ProspectiveTrainerStatuses.Dropped =>
                [
                    ProspectiveTrainerStatuses.New, ProspectiveTrainerStatuses.Contacted,
                    ProspectiveTrainerStatuses.Registered,
                ],
                _ => [],
            };
            if (from.Length == 0)
            {
                return Results.Problem(statusCode: 400, detail: "invalid-field-value");
            }
            return await ClaimAsync(db, requestId, prospectiveId, from, input.Status!, linkedUserId: null, ct);
        })
            .WithName("SetProspectiveTrainerStatus")
            .RequireFeature("F-0503");

        requests.MapPost("/{requestId}/prospective-trainers/{prospectiveId}/link", async (
            string requestId, string prospectiveId, ProspectiveLinkInputWire input,
            ExpertHubDbContext db, CancellationToken ct) =>
        {
            // `P-350` — an EXISTING, active Expert Hub user, by id. No account is
            // created and nothing is matched by name or address.
            if (!Guid.TryParse(input.UserId, out var userId)
                || !await db.Users.AnyAsync(u => u.UserId == userId && u.IsActive, ct))
            {
                return Results.Problem(statusCode: 400, detail: "user-not-found");
            }
            if (Guid.TryParse(requestId, out var request)
                && await db.ProspectiveTrainers.AnyAsync(
                    p => p.RequestId == request && p.LinkedUserId == userId, ct))
            {
                return Results.Problem(statusCode: 409, detail: "user-already-linked");
            }
            return await ClaimAsync(db, requestId, prospectiveId,
                [ProspectiveTrainerStatuses.New, ProspectiveTrainerStatuses.Contacted],
                ProspectiveTrainerStatuses.Registered, userId, ct);
        })
            .WithName("LinkProspectiveTrainer")
            .RequireFeature("F-0503");
    }

    /// <summary>A transition claims its row (`WHERE status IN @from`), so a
    /// double click cannot apply it twice.</summary>
    private static async Task<IResult> ClaimAsync(
        ExpertHubDbContext db, string requestId, string prospectiveId, string[] from, string to,
        Guid? linkedUserId, CancellationToken ct)
    {
        if (!Guid.TryParse(requestId, out var request) || !Guid.TryParse(prospectiveId, out var id)
            || !await db.ProspectiveTrainers.AnyAsync(p => p.ProspectiveId == id && p.RequestId == request, ct))
        {
            return Results.Problem(statusCode: 404, detail: "Referral not found.");
        }
        var now = DateTime.UtcNow;
        var claimed = await db.ProspectiveTrainers
            .Where(p => p.ProspectiveId == id && from.Contains(p.Status)
                && (linkedUserId == null || p.LinkedUserId == null))
            .ExecuteUpdateAsync(s => s
                .SetProperty(p => p.Status, to)
                .SetProperty(p => p.LinkedUserId, p => linkedUserId ?? p.LinkedUserId)
                .SetProperty(p => p.UpdatedAt, now), ct);
        if (claimed == 0)
        {
            return Results.Problem(statusCode: 409, detail: "status-changed");
        }
        return Results.Ok(await ListAsync(db, request, ct));
    }

    /// <summary>
    /// The request's referrals. A linked referral's status FOLLOWS its person's
    /// application (the owner's ruling): a submitted one is <c>applied</c>, an
    /// approved or active one <c>accredited</c>. That is brought up to date
    /// here, where it is read, so no other capability has to know about
    /// referrals.
    /// </summary>
    private static async Task<IReadOnlyList<ProspectiveTrainerWire>> ListAsync(
        ExpertHubDbContext db, Guid requestId, CancellationToken ct)
    {
        var rows = await db.ProspectiveTrainers
            .Where(p => p.RequestId == requestId)
            .OrderBy(p => p.CreatedAt)
            .ToListAsync(ct);
        var linked = rows.Where(r => r.LinkedUserId is not null).Select(r => r.LinkedUserId!.Value).ToList();
        var applications = await db.Applications.AsNoTracking()
            .Where(a => linked.Contains(a.ApplicantUserId) && a.Status != ApplicationStatuses.Draft)
            .ToListAsync(ct);
        var users = await db.Users.AsNoTracking()
            .Where(u => linked.Contains(u.UserId))
            .ToDictionaryAsync(u => u.UserId, u => u.FullNameAr, ct);
        var cvIds = rows.Select(r => r.CvAttachmentId).ToList();
        var files = await db.Attachments.AsNoTracking()
            .Where(a => cvIds.Contains(a.AttachmentId))
            .ToDictionaryAsync(a => a.AttachmentId, a => a.FileName, ct);

        var changed = false;
        var wires = new List<ProspectiveTrainerWire>();
        foreach (var row in rows)
        {
            var application = row.LinkedUserId is { } user
                ? applications.Where(a => a.ApplicantUserId == user)
                    .OrderByDescending(a => a.SubmittedAt ?? a.CreatedAt)
                    .FirstOrDefault()
                : null;
            if (application is not null && row.Status != ProspectiveTrainerStatuses.Dropped)
            {
                var follows = application.Status is ApplicationStatuses.Approved or ApplicationStatuses.Active
                    ? ProspectiveTrainerStatuses.Accredited
                    : ProspectiveTrainerStatuses.Applied;
                if (row.Status != follows || row.ApplicationId != application.ApplicationId)
                {
                    row.Status = follows;
                    row.ApplicationId = application.ApplicationId;
                    row.UpdatedAt = DateTime.UtcNow;
                    changed = true;
                }
            }
            wires.Add(new ProspectiveTrainerWire(
                row.ProspectiveId.ToString(), row.FullName, row.Email, row.Mobile,
                new ProspectiveCvWire(
                    files.GetValueOrDefault(row.CvAttachmentId, string.Empty),
                    Documents.AttachmentUploads.DownloadUrl(row.CvAttachmentId)),
                row.Status,
                row.LinkedUserId?.ToString(),
                row.LinkedUserId is { } who ? users.GetValueOrDefault(who) : null,
                application?.ApplicationId.ToString(),
                application?.Reference,
                application?.Status,
                ApplicationEndpoints.Iso(row.CreatedAt)));
        }
        if (changed)
        {
            await db.SaveChangesAsync(ct);
        }
        return wires;
    }

    private static IResult Refuse(string detail) =>
        Results.Problem(statusCode: 400, detail: detail,
            extensions: new Dictionary<string, object?> { ["fields"] = Field });
}
