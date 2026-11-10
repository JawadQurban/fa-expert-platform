using System.Text.Json;
using ExpertHub.Api.Applications;
using ExpertHub.Api.Auth;
using ExpertHub.Api.Interviews;
using ExpertHub.Api.Profiles;
using ExpertHub.Core.Domain;
using ExpertHub.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace ExpertHub.Api.Analytics;

/*
 * EH-TP-01 — Portal Home (`F-0906` المؤشرات الشخصية), behind `homeService.ts`:
 *
 *   GET v1/me/home
 *
 * `BR-0902` — own data only. Every figure below is keyed by the caller's own
 * user or trainer id and there is no parameter to widen, which is the same
 * ownership guarantee the rest of `/me/*` holds (`P-190`).
 *
 * `BR-0904` — no stored source. Nothing here is a persisted metric: the
 * application counts are read from CAP-01, the per-service counts from CAP-04's
 * record and CAP-05's engagements (BUG-057), the consent flag from the profile. The ONE persisted number is the
 * calculated rating, and it is persisted because MTM calculated it (`02D`,
 * `P-06`) — the platform still does not compute it.
 *
 * ⚠️ This is deliberately NOT the deferred management KPI set (`G9`/`G13`,
 * `DM-GAP-09`). It is the personal overview the journey describes, and it
 * stops there.
 */

internal sealed record HomeApplicationsWire(
    int Total, int InProgress, int Approved, int RequiresAction);

internal sealed record HomeNotificationWire(
    string Id, string Kind, string Title, string At, bool Read);

internal sealed record PortalHomeWire(
    string DisplayName,
    // Null for anyone who is not a trainer — a classification is a fact about
    // a trainer, and `null` is the honest answer for everybody else.
    string? Classification,
    HomeApplicationsWire Applications,
    int ProgramsCount,
    decimal? OverallRating,
    string RatingState,
    string? RatingLastRefreshedAt,
    bool VisibilityConsent,
    IReadOnlyList<HomeNotificationWire> Notifications,
    bool HasActivity,
    HomeInterviewWire? UpcomingInterview = null,
    // «بانتظارك» (`TR-Home-v2`, P-395) — what the caller owes a move on.
    IReadOnlyList<HomeTodoWire>? Todos = null,
    // BUG-057 (J-27) — one count per service the trainer delivers.
    HomeServiceCountsWire? Services = null,
    // BUG-072 (J-01, P-264) — whether «أكمل بيانات ملفك» is owed; see
    // `HomeEndpoints.ProfileCompletionRequiredAsync`.
    bool ProfileCompletionRequired = false);

/// <summary>
/// BUG-057 (J-27) — what the trainer has delivered for the Academy, one count
/// per service (`ApplicationServices`, the speaker excepted: a speaker is a
/// record type, not a service delivered through an engagement).
/// </summary>
/// <remarks>
/// <para><c>Programs</c> — the Academy's delivered-programme record
/// (`TRAINER_RECORD`, copied from FAST's closed plans, B-14) plus every live
/// <c>trainer</c>-service engagement whose FAST plan that record does not
/// already hold, so one programme is never counted twice.</para>
/// <para><c>Consultations</c>, <c>ContentDevelopment</c>, <c>QuestionWriting</c> —
/// live engagements (`ENGAGEMENT`) on an assignment request of service
/// <c>consultant</c>, <c>content-developer</c> and <c>question-writer</c>.</para>
/// <para>«Live» = every engagement except the two stored end states that mean it
/// was not delivered: <c>withdrawn</c> and <c>cancelled</c>.</para>
/// </remarks>
internal sealed record HomeServiceCountsWire(
    int Programs, int Consultations, int ContentDevelopment, int QuestionWriting)
{
    public static readonly HomeServiceCountsWire None = new(0, 0, 0, 0);
}

/// <summary>The caller's next confirmed interview (BUG-028), or a reschedule
/// they asked for and are waiting on — read from J-06's record, own scope.</summary>
/// <remarks><c>State</c> — one of <see cref="HomeInterviewStates"/>; <c>StartsAt</c>
/// is set only once a time is confirmed.</remarks>
internal sealed record HomeInterviewWire(
    string ApplicationId, string Reference, string? StartsAt, string? TicketNumber,
    bool ReschedulePending, string State = HomeInterviewStates.Scheduled);

/// <summary>Where the caller's next interview stands, as the home card says it.</summary>
internal static class HomeInterviewStates
{
    /// <summary>Times are proposed; the applicant has not picked one.</summary>
    public const string AwaitingSelection = "awaiting-selection";

    /// <summary>The applicant asked for another time and waits for it.</summary>
    public const string ReschedulePending = "reschedule-pending";

    /// <summary>A confirmed time, still ahead.</summary>
    public const string Scheduled = "scheduled";

    /// <summary>The confirmed time has started and the interview is under way.</summary>
    public const string InProgress = "in-progress";
}

/// <summary>The trainer's own overview — `F-0906`, own scope.</summary>
public static class HomeEndpoints
{
    /// <summary>
    /// «الحالات التي يجب أن يتصرف فيها المدرب» — draft and agreement-pending,
    /// the two states where the ball is in the trainer's court.
    /// </summary>
    private static readonly string[] RequiresActionStatuses =
    [
        ApplicationStatuses.Draft,
        ApplicationStatuses.AgreementPending,
    ];

    /// <summary>Still moving, from the applicant's side.</summary>
    private static readonly string[] InProgressStatuses =
    [
        ApplicationStatuses.Submitted,
        ApplicationStatuses.UnderReview,
        ApplicationStatuses.InterviewScheduled,
        ApplicationStatuses.InterviewCompleted,
        ApplicationStatuses.ApprovalInProgress,
    ];

    private static readonly string[] ApprovedStatuses =
    [
        ApplicationStatuses.Approved,
        ApplicationStatuses.Active,
    ];

    public static RouteGroupBuilder MapHomeEndpoints(this RouteGroupBuilder v1)
    {
        // Ownership, not a feature gate — the `/me/*` rule (`P-190`). A person
        // who has applied but holds no role yet still has a portal home, and
        // it is the first screen they see.
        v1.MapGet("/me/home", async (
            HttpContext http, ExpertHubDbContext db, IConfiguration configuration,
            CancellationToken ct) =>
        {
            var actor = await ActorResolution.ResolveActorAsync(http, db, ct);
            var profile = await db.TrainerProfiles
                .FirstOrDefaultAsync(p => p.UserId == actor.UserId, ct);

            // RUN-014 — counted by the status the applicant is SHOWN, so the
            // home cards and «طلباتي» agree about what is approved.
            var applications = (await db.Applications
                .Where(a => a.ApplicantUserId == actor.UserId)
                .Select(a => new
                {
                    a.Status,
                    CommitteeApproved = db.CommitteeSequences.Any(c => c.ApplicationId == a.ApplicationId
                        && c.Status == CommitteeSequenceStatuses.Approved),
                })
                .ToListAsync(ct))
                .Select(a => ApplicationEndpoints.ApplicantStatus(a.Status, a.CommitteeApproved))
                .ToList();
            var summary = new HomeApplicationsWire(
                applications.Count,
                applications.Count(s => InProgressStatuses.Contains(s)),
                applications.Count(s => ApprovedStatuses.Contains(s)),
                applications.Count(s => RequiresActionStatuses.Contains(s)));

            var (ratingState, overall, refreshedAt, _) = profile is null
                ? ("unavailable", (decimal?)null, (DateTime?)null,
                    (IReadOnlyList<(string Program, decimal Score)>)[])
                : await TrainerProfileService.RatingsAsync(db, profile.TrainerId, ct);

            var services = profile is null
                ? HomeServiceCountsWire.None
                : await ServiceCountsAsync(db, profile.TrainerId, ct);
            var programsCount = services.Programs;
            var delivered = services.Programs + services.Consultations
                + services.ContentDevelopment + services.QuestionWriting;

            /*
             * ⚠️ The classification follows the ROLE, on the owner's ruling of
             * 2026-09-08: the trainer role is granted from the Academy's own
             * record, and «the trainer is already [an] approved trainer».
             *
             * So a trainer sees their real classification when a trainer file
             * exists to derive one from, and `certified` when it does not —
             * because the Academy has already vouched for them. Somebody who
             * holds only the baseline role sees NO classification, which is
             * the defect this replaced: the page used to read «no trainer
             * file» as «certified» and greet people who had never applied as
             * «مدرب معتمد».
             */
            var isTrainer = await db.UserRoles.AnyAsync(
                ur => ur.UserId == actor.UserId
                    && db.Roles.Any(r => r.RoleId == ur.RoleId && r.Code == RoleCode.Trainer),
                ct);

            var classification = !isTrainer
                ? null
                : profile is null
                    ? TrainerClassifications.Certified
                    : TrainerProfileService.Classification(
                        await db.TrainerServices
                            .Where(s => s.TrainerId == profile.TrainerId).ToListAsync(ct));

            var notifications = await RecentNotificationsAsync(db, actor.UserId, ct);
            var upcomingInterview = await UpcomingInterviewAsync(
                db, actor.UserId, InterviewMeeting.Length(configuration), ct);
            var todos = await HomeTodos.ForAsync(
                db, actor.UserId, profile?.TrainerId, InterviewMeeting.Length(configuration), ct);

            return Results.Ok(new PortalHomeWire(
                actor.FullNameAr,
                classification,
                summary,
                programsCount,
                overall,
                ratingState,
                refreshedAt is { } at ? ApplicationEndpoints.Iso(at) : null,
                profile?.VisibilityConsent ?? false,
                notifications,
                // «مدرب جديد بلا أي نشاط» — the empty state is a fact about
                // the person, decided here so the page never guesses.
                HasActivity: applications.Count > 0
                    || delivered > 0
                    || notifications.Count > 0
                    || todos.Count > 0,
                UpcomingInterview: upcomingInterview,
                Todos: todos,
                Services: services,
                ProfileCompletionRequired: isTrainer && profile is null
                    && await ProfileCompletionRequiredAsync(db, actor.UserId, ct)));
        }).RequireAuthorization().WithName("PortalHome");

        return v1;
    }

    /// <summary>
    /// BUG-072 — the data half of «أكمل بيانات ملفك» (`P-264`). The caller has
    /// already been established as a trainer with no Expert Hub trainer file —
    /// the role granted from the Academy's own record (`P-234`), this
    /// platform's accreditation not yet behind them. Their data is incomplete
    /// until Expert Hub has received it, which is the moment they submit an
    /// application: submission is where `MissingOrInvalidFields` refuses a
    /// form with a required field still empty. A draft has not reached anyone.
    /// </summary>
    /// <remarks>
    /// The prompt used to ask everybody with no trainer file — including a
    /// person holding only the baseline role — and to keep asking a trainer
    /// whose application was already under review, because the trainer file
    /// is only created once an agreement is activated.
    /// </remarks>
    private static async Task<bool> ProfileCompletionRequiredAsync(
        ExpertHubDbContext db, Guid userId, CancellationToken ct) =>
        !await db.Applications.AnyAsync(
            a => a.ApplicantUserId == userId && a.Status != ApplicationStatuses.Draft, ct);

    /// <summary>
    /// BUG-057 — one count per service the trainer delivers; the definition of
    /// each is on <see cref="HomeServiceCountsWire"/>.
    /// </summary>
    private static async Task<HomeServiceCountsWire> ServiceCountsAsync(
        ExpertHubDbContext db, Guid trainerId, CancellationToken ct)
    {
        var engagements = await (
            from engagement in db.Engagements
            join slot in db.AssignmentSlots on engagement.SlotId equals slot.SlotId
            join request in db.AssignmentRequests on slot.RequestId equals request.RequestId
            where engagement.TrainerId == trainerId
                && engagement.Status != EngagementStatuses.Withdrawn
                && engagement.Status != EngagementStatuses.Cancelled
            select new { request.ServiceType, request.FormValues })
            .AsNoTracking()
            .ToListAsync(ct);
        var records = await db.TrainerRecords.AsNoTracking()
            .Where(r => r.TrainerId == trainerId)
            .Select(r => r.FastPlanId)
            .ToListAsync(ct);
        var recordedPlans = records
            .Select(NormalisedPlan)
            .OfType<string>()
            .ToHashSet(StringComparer.Ordinal);

        int Count(string service) => engagements.Count(e => e.ServiceType == service);

        // A programme engagement whose FAST plan already closed into the
        // record is that record's row, not a second programme.
        var programmesNotYetRecorded = engagements.Count(e =>
            e.ServiceType == ApplicationServices.Trainer
            && !(NormalisedPlan(FastPlanOf(e.FormValues)) is { } plan && recordedPlans.Contains(plan)));

        return new HomeServiceCountsWire(
            records.Count + programmesNotYetRecorded,
            Count(ApplicationServices.Consultant),
            Count(ApplicationServices.ContentDeveloper),
            Count(ApplicationServices.QuestionWriter));
    }

    /// <summary>The FAST plan a request was linked to (RUN-030), from its form.</summary>
    private static string? FastPlanOf(string formValues)
    {
        try
        {
            using var document = JsonDocument.Parse(formValues);
            return document.RootElement.ValueKind == JsonValueKind.Object
                && document.RootElement.TryGetProperty("fastPlanId", out var plan)
                && plan.ValueKind == JsonValueKind.String
                    ? plan.GetString()
                    : null;
        }
        catch (JsonException)
        {
            // A form we cannot read links no plan; the engagement still counts.
            return null;
        }
    }

    /// <summary>A plan id in one spelling, so a GUID in either case matches.</summary>
    private static string? NormalisedPlan(string? plan) =>
        string.IsNullOrWhiteSpace(plan) ? null
        : Guid.TryParse(plan, out var id) ? id.ToString("D")
        : plan.Trim();

    /// <summary>
    /// The caller's interview that is still ahead of them, in whichever J-06
    /// state it is in: times proposed and waiting for their pick, a reschedule
    /// they asked for, a confirmed time, or one under way now. Null when there
    /// is none — an ended interview is behind them and is not «upcoming».
    /// </summary>
    /// <remarks>
    /// BUG-028, second pass. The first fix read only a CONFIRMED slot (or a
    /// pending reschedule), so the most common state an applicant opens their
    /// home in — screening has just proposed times and nothing is picked yet —
    /// showed no interview at all, which is exactly what UAT reported. It also
    /// dropped an interview the minute it started, and still showed one on an
    /// application that had since been decided. The state is now the applicant
    /// phase the application page itself shows (`ApplicantPhaseOf`), so the two
    /// screens cannot disagree.
    /// </remarks>
    private static async Task<HomeInterviewWire?> UpcomingInterviewAsync(
        ExpertHubDbContext db, Guid userId, TimeSpan interviewLength, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var candidates = await (
            from interview in db.Interviews
            join application in db.Applications on interview.ApplicationId equals application.ApplicationId
            where application.ApplicantUserId == userId
                && ApplicationStatuses.Undecided.Contains(application.Status)
                && interview.Status != InterviewStatuses.Completed
                && interview.DecisionKind == null
            select new { Interview = interview, application.Reference })
            .AsNoTracking()
            .ToListAsync(ct);
        if (candidates.Count == 0)
        {
            return null;
        }
        var interviewIds = candidates.Select(c => c.Interview.InterviewId).ToList();
        var slots = await db.InterviewSlots.AsNoTracking()
            .Where(s => interviewIds.Contains(s.InterviewId) && !s.IsSuperseded)
            .ToListAsync(ct);

        var next = candidates
            .Select(c =>
            {
                var open = slots.Where(s => s.InterviewId == c.Interview.InterviewId).ToList();
                var phase = InterviewEndpoints.ApplicantPhaseOf(c.Interview, open, interviewLength, now);
                var confirmed = open.FirstOrDefault(s => s.SlotId == c.Interview.ConfirmedSlotId);
                var state = c.Interview.RescheduleRequestedAt is not null ? HomeInterviewStates.ReschedulePending
                    : phase switch
                    {
                        InterviewPhases.AwaitingSelection => HomeInterviewStates.AwaitingSelection,
                        InterviewPhases.Scheduled => HomeInterviewStates.Scheduled,
                        InterviewPhases.InProgress => HomeInterviewStates.InProgress,
                        _ => null,
                    };
                // The earliest time still choosable orders a proposal; a
                // confirmed time orders itself.
                var sortAt = confirmed?.StartsAt
                    ?? open.Where(s => s.StartsAt > now).Select(s => (DateTime?)s.StartsAt).Min();
                return new { c.Interview, c.Reference, State = state, StartsAt = confirmed?.StartsAt, SortAt = sortAt };
            })
            .Where(c => c.State is not null)
            .OrderBy(c => c.SortAt ?? DateTime.MaxValue)
            .FirstOrDefault();
        return next is null
            ? null
            : new HomeInterviewWire(
                next.Interview.ApplicationId.ToString(),
                next.Reference ?? string.Empty,
                next.State is HomeInterviewStates.Scheduled or HomeInterviewStates.InProgress
                    && next.StartsAt is { } at
                    ? ApplicationEndpoints.Iso(at)
                    : null,
                next.Interview.TicketNumber,
                ReschedulePending: next.State == HomeInterviewStates.ReschedulePending,
                State: next.State!);
    }

    /// <summary>
    /// The newest in-platform notifications, with their titles taken from the
    /// template that was actually sent — `BR-0701` allows nothing else to
    /// have been sent, and the log stores the code and version, so the
    /// subject is recoverable rather than re-composed.
    /// </summary>
    /// <remarks>
    /// ⚠️ Two honest gaps, both `DM-GAP-08`. <b>`read` is always false</b>:
    /// `NOTIFICATION_LOG` records what was SENT, and the product has no
    /// read-state table — the log is append-only by design (`BR-1204`'s
    /// sibling rule), so marking one read is not a write it can accept.
    /// <b>`kind` is always `info`</b>: the event catalogue carries no tone,
    /// and assigning `success`/`action` per event would be inventing meaning
    /// for twenty events the Academy has not written yet. Exactly `P-128`'s
    /// reasoning for the ERP status — render as given, tone identically, and
    /// let the answer arrive rather than guessing it.
    /// </remarks>
    private static async Task<List<HomeNotificationWire>> RecentNotificationsAsync(
        ExpertHubDbContext db, Guid userId, CancellationToken ct)
    {
        var entries = await db.NotificationLog
            .Where(l => l.RecipientUserId == userId
                && l.Channel == NotificationChannels.InPlatform)
            .OrderByDescending(l => l.SentAt)
            .Take(5)
            .ToListAsync(ct);
        if (entries.Count == 0)
        {
            return [];
        }

        var codes = entries.Select(e => e.TemplateCode).Distinct().ToList();
        var subjects = await db.NotificationTemplates
            .Where(t => codes.Contains(t.Code))
            .Select(t => new { t.Code, t.Version, t.SubjectAr })
            .ToListAsync(ct);
        var events = await db.NotificationEvents
            .Select(e => new { e.EventCode, e.NameAr })
            .ToListAsync(ct);

        return [.. entries.Select(entry => new HomeNotificationWire(
            entry.LogId.ToString(),
            "info",
            // The subject as it was rendered and sent — placeholders filled
            // in — wins over the template's raw wording.
            entry.Subject
            ?? subjects.FirstOrDefault(

                    s => s.Code == entry.TemplateCode && s.Version == entry.TemplateVersion)
                ?.SubjectAr
                // No template row (it was edited into a new version, or the
                // matrix has not been written yet): the event's catalogued
                // name is what the platform can truthfully say it was about.
                ?? events.FirstOrDefault(e => e.EventCode == entry.EventCode)?.NameAr
                ?? entry.EventCode,
            ApplicationEndpoints.Iso(entry.SentAt),
            Read: false))];
    }
}
