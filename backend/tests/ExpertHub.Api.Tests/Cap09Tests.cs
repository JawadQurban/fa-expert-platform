using System.Net;
using System.Text.Json;
using ExpertHub.Core.Domain;
using ExpertHub.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;

namespace ExpertHub.Api.Tests;

/// <summary>
/// BE-12 — CAP-09. The capability owns no source data (§8.9.1), so the tests
/// are mostly about what it does NOT do: it writes nothing, it invents no
/// metric, and it hands a role only the dashboard that role was given.
/// </summary>
public sealed class Cap09Tests
    : IClassFixture<WebApplicationFactory<Program>>, IAsyncLifetime, IDisposable
{
    private readonly WebApplicationFactory<Program> _factory;
    private readonly LocalDbFixture _database = new();
    private readonly TestOidc.FakeTokenEndpoint _tokenEndpoint = new();

    private WebApplicationFactory<Program>? _configured;

    public Cap09Tests(WebApplicationFactory<Program> factory) => _factory = factory;

    public async Task InitializeAsync()
    {
        await _database.InitializeAsync();
        _configured = TestOidc.Configure(
            _factory,
            _tokenEndpoint,
            ("ConnectionStrings:ExpertHub", _database.ConnectionString));
    }

    public async Task DisposeAsync()
    {
        _configured?.Dispose();
        await _database.DisposeAsync();
    }

    public void Dispose() => _tokenEndpoint.Dispose();

    /* ── §8.9.1 — owns no source data ──────────────────────────────────────── */

    [Fact]
    public async Task The_capability_has_no_write_operation_on_any_surface()
    {
        using var manager = await SignInAsync("cap09-mgr-w", "مدير", RoleCode.Manager);

        foreach (var path in new[]
        {
            "/api/v1/internal/dashboard",
            "/api/v1/me/home",
            // The export half `F-0905` names — unbuilt, and it must not be
            // reachable by guessing, because `Q26` defines no report.
            "/api/v1/internal/reports",
            "/api/v1/internal/reports/run",
        })
        {
            foreach (var method in new[] { HttpMethod.Post, HttpMethod.Put, HttpMethod.Delete })
            {
                using var request = new HttpRequestMessage(method, path);
                using var response = await manager.SendAsync(request);
                Assert.True(
                    response.StatusCode is HttpStatusCode.NotFound
                        or HttpStatusCode.MethodNotAllowed,
                    $"{method} {path} answered {(int)response.StatusCode} — CAP-09 owns no "
                        + "source data and has no write path (§8.9.1).");
            }
        }
    }

    [Fact]
    public async Task A_dashboard_read_stages_nothing_at_all()
    {
        using var manager = await SignInAsync("cap09-mgr-t", "مدير", RoleCode.Manager);
        await SeedApplicationAsync("cap09-app-t", ApplicationStatuses.UnderReview);

        // The rule stated where it can be checked: after serving the whole
        // dashboard, the change tracker holds nothing. A metric that quietly
        // cached a total would fail here.
        await using var db = _database.CreateContext();
        var before = db.ChangeTracker.Entries().Count();
        await GetAsync(manager, "/api/v1/internal/dashboard");
        Assert.Equal(before, db.ChangeTracker.Entries().Count());
        Assert.False(db.ChangeTracker.HasChanges());
    }

    /* ── the dashboard is definition-driven and role-scoped ────────────────── */

    [Fact]
    public async Task The_tiles_come_from_the_seeded_definitions_in_their_placed_order()
    {
        using var staff = await SignInAsync("cap09-staff", "موظف", RoleCode.Staff);

        var dashboard = await GetAsync(staff, "/api/v1/internal/dashboard");
        var ids = dashboard.GetProperty("metrics").EnumerateArray()
            .Select(m => m.GetProperty("id").GetString()!).ToArray();
        Assert.Equal(
            new[]
            {
                "awaiting-screening", "in-screening", "interviews",
                "awaiting-decision", "materials-awaiting-approval",
            },
            ids);

        // Every tile names where it drills. Four open the inbox by status;
        // «مواد بانتظار الاعتماد» opens the submission queue, which has no
        // application status — so it carries none rather than a plausible one.
        var material = dashboard.GetProperty("metrics").EnumerateArray()
            .Single(m => m.GetProperty("id").GetString() == "materials-awaiting-approval");
        Assert.Equal("submissions", material.GetProperty("target").GetProperty("queue").GetString());
        Assert.Equal(
            JsonValueKind.Null,
            material.GetProperty("target").GetProperty("status").ValueKind);

        var screening = dashboard.GetProperty("metrics").EnumerateArray()
            .Single(m => m.GetProperty("id").GetString() == "in-screening");
        Assert.Equal("applications",
            screening.GetProperty("target").GetProperty("queue").GetString());
        Assert.Equal("under-review",
            screening.GetProperty("target").GetProperty("status").GetString());
    }

    [Fact]
    public async Task The_counts_are_read_from_the_capabilities_that_own_them()
    {
        using var staff = await SignInAsync("cap09-staff-2", "موظف", RoleCode.Staff);
        await SeedApplicationAsync("cap09-a1", ApplicationStatuses.Submitted);
        await SeedApplicationAsync("cap09-a2", ApplicationStatuses.UnderReview);
        await SeedApplicationAsync("cap09-a3", ApplicationStatuses.UnderReview);
        // A draft is nobody's queue item — `BR-0107`, and the inbox agrees.
        await SeedApplicationAsync("cap09-a4", ApplicationStatuses.Draft);

        var dashboard = await GetAsync(staff, "/api/v1/internal/dashboard");
        Assert.Equal(1, ValueOf(dashboard, "awaiting-screening"));
        Assert.Equal(2, ValueOf(dashboard, "in-screening"));
        Assert.Equal(0, ValueOf(dashboard, "interviews"));
        // CAP-05 owns this one; nothing is pending approval yet.
        Assert.Equal(0, ValueOf(dashboard, "materials-awaiting-approval"));
        Assert.Equal(3, dashboard.GetProperty("totalOpen").GetInt32());
    }

    /* ── P-395 — «روابط سريعة» follow the caller's features ───────────────── */

    [Fact]
    public async Task The_quick_links_are_exactly_the_pages_the_callers_features_open()
    {
        (string Id, string[] Features)[] pages =
        [
            ("inbox", ["F-0407"]),
            ("service-requests", ["F-0305"]),
            ("assignments", ["F-0501", "F-0503"]),
            ("submissions", ["F-0506"]),
            ("agreements", ["F-0302"]),
            ("trainers", ["F-0410"]),
            ("directory", []),
        ];
        var roles = new (string Subject, RoleCode Role)[]
        {
            ("cap09-ql-staff", RoleCode.Staff),
            ("cap09-ql-exec", RoleCode.Executive),
        };
        var seen = new List<string[]>();
        foreach (var (subject, role) in roles)
        {
            using var client = await SignInAsync(subject, subject, role);
            var links = (await GetAsync(client, "/api/v1/internal/dashboard"))
                .GetProperty("quickLinks").EnumerateArray()
                .Select(l => l.GetString()!).ToArray();

            // Read independently from the matrix the endpoints gate on.
            await using var db = _database.CreateContext();
            var userId = (await db.Users.SingleAsync(u => u.ExternalIdentityId == subject)).UserId;
            var held = await (
                from userRole in db.UserRoles
                join grant in db.RolePermissions on userRole.RoleId equals grant.RoleId
                join permission in db.Permissions on grant.PermissionId equals permission.PermissionId
                where userRole.UserId == userId
                select permission.FeatureCode).ToListAsync();
            Assert.Equal(
                pages.Where(p => p.Features.Length == 0 || p.Features.Any(held.Contains))
                    .Select(p => p.Id).ToArray(),
                links);
            // The public directory needs no feature, so it is always offered.
            Assert.Contains("directory", links);
            seen.Add(links);
        }
        // The staff member works the inbox; the executive's matrix decides theirs.
        Assert.Contains("inbox", seen[0]);
    }

    /* ── P-395 — the inbox's status tabs carry a count each ───────────────── */

    [Fact]
    public async Task The_inbox_counts_each_status_under_the_lists_own_search_but_not_its_status_filter()
    {
        using var staff = await SignInAsync("cap09-inbox-staff", "موظف", RoleCode.Staff);
        await SeedApplicationAsync("inbox-match-1", ApplicationStatuses.Submitted);
        await SeedApplicationAsync("inbox-match-2", ApplicationStatuses.UnderReview);
        await SeedApplicationAsync("inbox-match-2", ApplicationStatuses.UnderReview);
        await SeedApplicationAsync("inbox-match-3", ApplicationStatuses.Rejected);
        // Outside the search, and a draft nobody's queue holds (`BR-0107`).
        await SeedApplicationAsync("cap09-elsewhere", ApplicationStatuses.UnderReview);
        await SeedApplicationAsync("inbox-match-4", ApplicationStatuses.Draft);

        var inbox = await GetAsync(staff,
            "/api/v1/internal/applications?page=1&pageSize=20&status=submitted&search=inbox-match");

        // The list honours both filters…
        Assert.Equal(1, inbox.GetProperty("totalCount").GetInt32());
        // …and the counts honour the search only, one entry per status held.
        var counts = inbox.GetProperty("statusCounts").EnumerateArray().ToDictionary(
            c => c.GetProperty("status").GetString()!, c => c.GetProperty("count").GetInt32());
        Assert.Equal(
            new Dictionary<string, int>
            {
                [ApplicationStatuses.Rejected] = 1,
                [ApplicationStatuses.Submitted] = 1,
                [ApplicationStatuses.UnderReview] = 2,
            },
            counts);
    }

    [Fact]
    public async Task A_role_whose_metrics_nobody_defined_gets_an_empty_dashboard()
    {
        using var coordinator = await SignInAsync(
            "cap09-centre", "منسق مركز", RoleCode.CentreCoordinator);
        using var executive = await SignInAsync("cap09-exec", "الإدارة العليا", RoleCode.Executive);
        await SeedApplicationAsync("cap09-a5", ApplicationStatuses.UnderReview);

        // §8.9 names both dashboards and defines neither one's metrics
        // (`Q26`). Empty says "nobody has decided"; the employee's tiles
        // would say something the Academy never said.
        foreach (var client in new[] { coordinator, executive })
        {
            var dashboard = await GetAsync(client, "/api/v1/internal/dashboard");
            Assert.Empty(dashboard.GetProperty("metrics").EnumerateArray());
            // The rest of the page is still theirs — the queue peek and the
            // open count are not metrics and were never role-scoped.
            Assert.Equal(1, dashboard.GetProperty("totalOpen").GetInt32());
        }
    }

    [Fact]
    public async Task A_role_with_no_dashboard_row_still_reaches_the_page()
    {
        // The system administrator has no `DASHBOARD` row — §8.9 names four
        // and theirs is not among them. That must not be a 500.
        using var admin = await SignInAsync(
            "cap09-admin", "مشرف النظام", RoleCode.SystemAdministrator);
        using var response = await admin.GetAsync("/api/v1/internal/dashboard");
        // They hold none of `F-0901`→`F-0904` either, so the gate answers
        // first — and it answers 403, not 500.
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    /* ── `F-0906` — the trainer's own overview ─────────────────────────────── */

    [Fact]
    public async Task The_portal_home_counts_only_the_callers_own_applications()
    {
        using var mine = await SignInAsync("cap09-trn-1", "مدرب الرئيسية", null);
        using var theirs = await SignInAsync("cap09-trn-2", "مدرب آخر", null);
        await SeedApplicationAsync("cap09-trn-1", ApplicationStatuses.Draft);
        await SeedApplicationAsync("cap09-trn-1", ApplicationStatuses.UnderReview);
        await SeedApplicationAsync("cap09-trn-2", ApplicationStatuses.UnderReview);

        var home = await GetAsync(mine, "/api/v1/me/home");
        var applications = home.GetProperty("applications");
        // `BR-0902` — own data only, and there is no parameter to widen.
        Assert.Equal(2, applications.GetProperty("total").GetInt32());
        Assert.Equal(1, applications.GetProperty("inProgress").GetInt32());
        // A draft is the trainer's own move to make.
        Assert.Equal(1, applications.GetProperty("requiresAction").GetInt32());
        Assert.Equal("مدرب الرئيسية", home.GetProperty("displayName").GetString());
        Assert.True(home.GetProperty("hasActivity").GetBoolean());
    }

    [Fact]
    public async Task A_brand_new_person_gets_the_empty_state_rather_than_zeroes_that_look_wrong()
    {
        using var newcomer = await SignInAsync("cap09-new", "قادم جديد", null);

        var home = await GetAsync(newcomer, "/api/v1/me/home");
        Assert.False(home.GetProperty("hasActivity").GetBoolean());
        Assert.Equal(0, home.GetProperty("programsCount").GetInt32());
        Assert.False(home.GetProperty("visibilityConsent").GetBoolean());
        // No trainer file, so no rating source — `unavailable`, never 0.0,
        // which would read as "we rated you nothing".
        Assert.Equal("unavailable", home.GetProperty("ratingState").GetString());
        Assert.Equal(JsonValueKind.Null, home.GetProperty("overallRating").ValueKind);
        Assert.Empty(home.GetProperty("notifications").EnumerateArray());

        /*
         * ⚠️ Reported from the testing server: this person was greeted as
         * «مدرب معتمد». The endpoint answered `certified` whenever there was
         * no trainer file — reading the ABSENCE of evidence as the evidence.
         * A classification belongs to a trainer, and this person holds only
         * the baseline `individual` role.
         */
        Assert.Equal(JsonValueKind.Null, home.GetProperty("classification").ValueKind);
    }

    [Fact]
    public async Task A_trainer_carries_a_classification_because_the_Academy_vouched_for_them()
    {
        /*
         * Owner ruling, 2026-09-08: the trainer role comes from the Academy's
         * own record, and «the trainer is already [an] approved trainer». So a
         * trainer with no trainer file yet is `certified` — the Academy has
         * vouched for them — while somebody holding only `individual` gets no
         * classification at all. The difference between this and the defect it
         * replaced is WHO gets the badge, not whether one exists.
         */
        using var trainer = await SignInAsync(
            "cap09-trainer-role", "مدرب معتمد", RoleCode.Trainer);

        var home = await GetAsync(trainer, "/api/v1/me/home");

        Assert.Equal("certified", home.GetProperty("classification").GetString());
    }

    [Fact]
    public async Task A_notification_carries_the_subject_that_was_actually_sent()
    {
        using var trainer = await SignInAsync("cap09-notif", "مدرب الإشعارات", null);
        await using (var db = _database.CreateContext())
        {
            var user = await db.Users.SingleAsync(u => u.ExternalIdentityId == "cap09-notif");
            // No template is seeded — `Q33` leaves every message unwritten —
            // so the test writes the one it claims was sent.
            var template = new NotificationTemplate
            {
                TemplateId = Guid.NewGuid(),
                Code = "TPL-CAP09-TEST",
                SubjectAr = "تم اعتماد طلبك",
                SubjectEn = "Your application was approved",
                BodyAr = "نص",
                BodyEn = "body",
                Placeholders = "[]",
                Version = 1,
                Status = TemplateStatuses.Approved,
                UpdatedAt = DateTime.UtcNow,
                UpdatedBy = user.UserId,
            };
            db.NotificationTemplates.Add(template);
            db.AppendNotificationLog(new NotificationLogEntry
            {
                LogId = Guid.NewGuid(),
                EventCode = "EV-0101",
                RecipientUserId = user.UserId,
                Channel = NotificationChannels.InPlatform,
                Language = "ar",
                TemplateCode = template.Code,
                TemplateVersion = template.Version,
                SendStatus = "sent",
                SentAt = DateTime.UtcNow,
            });
            await db.SaveChangesAsync();
        }

        var home = await GetAsync(trainer, "/api/v1/me/home");
        var notification = home.GetProperty("notifications").EnumerateArray().Single();
        // The subject that was actually sent, recovered from the code and
        // version the log stored — never re-composed here.
        Assert.Equal("تم اعتماد طلبك", notification.GetProperty("title").GetString());
        // ⚠️ Both are `DM-GAP-08` held honestly: the log records what was
        // SENT and has no read state, and the event catalogue carries no tone.
        Assert.False(notification.GetProperty("read").GetBoolean());
        Assert.Equal("info", notification.GetProperty("kind").GetString());
        Assert.True(home.GetProperty("hasActivity").GetBoolean());
    }

    [Fact]
    public async Task Both_homes_show_the_upcoming_interview_and_staff_see_reschedule_requests()
    {
        // BUG-028 / BUG-029 — neither home showed an interview, and an
        // applicant's reschedule request reached nobody.
        using var trainer = await SignInAsync("cap09-interviewee", "مدرب المقابلة", null);
        using var staff = await SignInAsync("cap09-staff-interviews", "موظف", RoleCode.Staff);
        await SeedApplicationAsync("cap09-interviewee", ApplicationStatuses.InterviewScheduled);
        await SeedApplicationAsync("cap09-rescheduler", ApplicationStatuses.InterviewScheduled);
        var startsAt = DateTime.UtcNow.Date.AddDays(3).AddHours(9);
        await using (var db = _database.CreateContext())
        {
            foreach (var subject in new[] { "cap09-interviewee", "cap09-rescheduler" })
            {
                var application = await db.Applications.SingleAsync(
                    a => db.Users.Any(u => u.UserId == a.ApplicantUserId && u.ExternalIdentityId == subject));
                var interview = new Interview
                {
                    InterviewId = Guid.NewGuid(),
                    ApplicationId = application.ApplicationId,
                    Status = InterviewStatuses.Scheduled,
                    TicketNumber = $"T-{subject}",
                    CreatedAt = DateTime.UtcNow,
                };
                db.Interviews.Add(interview);
                await db.SaveChangesAsync();
                var slot = new InterviewSlot
                {
                    SlotId = Guid.NewGuid(), InterviewId = interview.InterviewId, StartsAt = startsAt,
                };
                db.InterviewSlots.Add(slot);
                await db.SaveChangesAsync();
                interview.ConfirmedSlotId = slot.SlotId;
                if (subject == "cap09-rescheduler")
                {
                    interview.RescheduleRequestedAt = DateTime.UtcNow;
                    interview.RescheduleNote = "ظرف طارئ";
                }
                await db.SaveChangesAsync();
            }
        }

        var home = await GetAsync(trainer, "/api/v1/me/home");
        var upcoming = home.GetProperty("upcomingInterview");
        Assert.Equal("T-cap09-interviewee", upcoming.GetProperty("ticketNumber").GetString());
        Assert.False(upcoming.GetProperty("reschedulePending").GetBoolean());
        Assert.Equal(startsAt, upcoming.GetProperty("startsAt").GetDateTime().ToUniversalTime());

        var dashboard = await GetAsync(staff, "/api/v1/internal/dashboard");
        // The one waiting on a reschedule has no time to keep — it is an action item instead.
        Assert.Equal("T-cap09-interviewee",
            dashboard.GetProperty("upcomingInterviews").EnumerateArray().Single()
                .GetProperty("ticketNumber").GetString());
        var request = dashboard.GetProperty("rescheduleRequests").EnumerateArray().Single();
        Assert.Equal("cap09-rescheduler", request.GetProperty("applicantName").GetString());
        Assert.Equal("ظرف طارئ", request.GetProperty("note").GetString());
    }

    [Fact]
    public async Task The_home_to_do_list_carries_only_the_callers_own_open_moves()
    {
        // TR-Home-v2 «بانتظارك» (P-395) — read from the tables the linked pages
        // read, under the same ownership, never assembled in the browser.
        using var trainer = await SignInAsync("cap09-todo", "مدرب المهام", null);
        using var other = await SignInAsync("cap09-todo-other", "مدرب آخر", null);
        await SeedApplicationAsync("cap09-todo", ApplicationStatuses.Draft);
        await SeedApplicationAsync("cap09-todo", ApplicationStatuses.InterviewScheduled);
        await SeedApplicationAsync("cap09-todo", ApplicationStatuses.AgreementPending);
        await SeedApplicationAsync("cap09-todo-other", ApplicationStatuses.Draft);

        var dueAt = DateTime.UtcNow.AddDays(5);
        await using (var db = _database.CreateContext())
        {
            var user = await db.Users.SingleAsync(u => u.ExternalIdentityId == "cap09-todo");
            var otherUser = await db.Users.SingleAsync(u => u.ExternalIdentityId == "cap09-todo-other");
            var apps = await db.Applications.Where(a => a.ApplicantUserId == user.UserId).ToListAsync();
            var interviewing = apps.Single(a => a.Status == ApplicationStatuses.InterviewScheduled);
            var agreementApp = apps.Single(a => a.Status == ApplicationStatuses.AgreementPending);

            var profile = NewProfile(user.UserId, agreementApp.ApplicationId);
            var otherProfile = NewProfile(otherUser.UserId,
                await db.Applications.Where(a => a.ApplicantUserId == otherUser.UserId)
                    .Select(a => a.ApplicationId).SingleAsync());
            db.TrainerProfiles.AddRange(profile, otherProfile);
            db.Agreements.Add(new Agreement
            {
                AgreementId = Guid.NewGuid(),
                TrainerUserId = user.UserId,
                ApplicationId = agreementApp.ApplicationId,
                Reference = "AGR-2026-0901",
                Status = AgreementStatuses.SentToApplicant,
                FieldValues = "{}",
                CreatedBy = user.UserId,
                CreatedAt = DateTime.UtcNow,
                SentToApplicantAt = DateTime.UtcNow,
            });
            var interview = new Interview
            {
                InterviewId = Guid.NewGuid(),
                ApplicationId = interviewing.ApplicationId,
                Status = InterviewStatuses.AwaitingSelection,
                CreatedAt = DateTime.UtcNow,
            };
            db.Interviews.Add(interview);
            await db.SaveChangesAsync();
            db.InterviewSlots.Add(new InterviewSlot
            {
                SlotId = Guid.NewGuid(), InterviewId = interview.InterviewId,
                StartsAt = DateTime.UtcNow.AddDays(4),
            });

            // Mine: one open offer, one lapsed one, one engagement owing material
            // and one withdrawn engagement whose material nobody owes.
            AddOffer(db, profile.TrainerId, user.UserId, "ASR-TODO-1", OfferStatuses.AwaitingResponse, dueAt);
            AddOffer(db, profile.TrainerId, user.UserId, "ASR-TODO-LAPSED", OfferStatuses.AwaitingResponse,
                DateTime.UtcNow.AddHours(-1));
            AddEngagementWithMaterial(db, profile.TrainerId, user.UserId, "ASR-TODO-MAT",
                EngagementStatuses.Upcoming, SubmissionStatuses.ChangesRequested);
            AddEngagementWithMaterial(db, profile.TrainerId, user.UserId, "ASR-TODO-GONE",
                EngagementStatuses.Withdrawn, SubmissionStatuses.AwaitingUpload);
            // Theirs: never on my list.
            AddOffer(db, otherProfile.TrainerId, otherUser.UserId, "ASR-TODO-THEIRS",
                OfferStatuses.AwaitingResponse, dueAt);
            await db.SaveChangesAsync();
        }

        var todos = (await GetAsync(trainer, "/api/v1/me/home")).GetProperty("todos")
            .EnumerateArray().ToList();

        Assert.Equal(
            new[] { "offer", "agreement", "interview", "material", "draft" },
            todos.Select(t => t.GetProperty("kind").GetString()).ToArray());
        var offer = todos[0];
        Assert.Equal("ASR-TODO-1", offer.GetProperty("reference").GetString());
        Assert.Equal("برنامج ASR-TODO-1", offer.GetProperty("programName").GetString());
        Assert.Equal(1, offer.GetProperty("slotNumber").GetInt32());
        Assert.Equal("SLA-0501", offer.GetProperty("sla").GetProperty("slaId").GetString());
        Assert.True(offer.GetProperty("sla").GetProperty("daysRemaining").GetInt32() > 0);
        Assert.Equal("ASR-TODO-MAT", todos[3].GetProperty("reference").GetString());
        Assert.Equal("changes_requested", todos[3].GetProperty("status").GetString());
        Assert.Equal(JsonValueKind.Null, todos[4].GetProperty("reference").ValueKind);
        Assert.Equal(JsonValueKind.String, todos[4].GetProperty("updatedAt").ValueKind);

        // The other trainer sees their own draft and offer, none of mine.
        var theirs = (await GetAsync(other, "/api/v1/me/home")).GetProperty("todos")
            .EnumerateArray().ToList();
        Assert.Equal(new[] { "offer", "draft" },
            theirs.Select(t => t.GetProperty("kind").GetString()).ToArray());
        Assert.Equal("ASR-TODO-THEIRS", theirs[0].GetProperty("reference").GetString());
    }

    [Fact]
    public async Task The_home_counts_each_service_the_trainer_delivers_and_a_zero_one_still_reads_zero()
    {
        /*
         * BUG-057 (J-27) — the home showed one «البرامج» figure. It now carries
         * one count per service the trainer delivers for the Academy, read from
         * the records that own them:
         *   programmes = the Academy's delivered-programme record (TRAINER_RECORD)
         *                + live trainer-service engagements not yet in it;
         *   the other three = live engagements on a request of that service.
         * Withdrawn and cancelled engagements are not delivered, so not counted.
         */
        using var trainer = await SignInAsync("cap09-services", "مدرب الخدمات", RoleCode.Trainer);
        await SeedApplicationAsync("cap09-services", ApplicationStatuses.Active);
        var recordedPlan = Guid.NewGuid();
        await using (var db = _database.CreateContext())
        {
            var user = await db.Users.SingleAsync(u => u.ExternalIdentityId == "cap09-services");
            var application = await db.Applications.SingleAsync(a => a.ApplicantUserId == user.UserId);
            var profile = NewProfile(user.UserId, application.ApplicationId);
            db.TrainerProfiles.Add(profile);
            foreach (var plan in new string?[] { recordedPlan.ToString(), null })
            {
                db.TrainerRecords.Add(new TrainerRecord
                {
                    RecordId = Guid.NewGuid(),
                    TrainerId = profile.TrainerId,
                    ProgramNameAr = "برنامج سابق",
                    ProgramNameEn = "Past programme",
                    Role = "مدرب",
                    DeliveredFrom = DateTime.UtcNow.AddYears(-1),
                    FastPlanId = plan,
                });
            }
            // A programme engagement whose FAST plan the record already holds —
            // one programme, never two.
            AddEngagement(db, profile.TrainerId, user.UserId, "ASR-SVC-1",
                ApplicationServices.Trainer, EngagementStatuses.Upcoming, recordedPlan);
            AddEngagement(db, profile.TrainerId, user.UserId, "ASR-SVC-2",
                ApplicationServices.Trainer, EngagementStatuses.Upcoming, null);
            AddEngagement(db, profile.TrainerId, user.UserId, "ASR-SVC-3",
                ApplicationServices.Consultant, EngagementStatuses.Upcoming, null);
            AddEngagement(db, profile.TrainerId, user.UserId, "ASR-SVC-4",
                ApplicationServices.Consultant, EngagementStatuses.Completed, null);
            AddEngagement(db, profile.TrainerId, user.UserId, "ASR-SVC-5",
                ApplicationServices.ContentDeveloper, EngagementStatuses.InProgress, null);
            // Not delivered: never counted.
            AddEngagement(db, profile.TrainerId, user.UserId, "ASR-SVC-6",
                ApplicationServices.ContentDeveloper, EngagementStatuses.Withdrawn, null);
            AddEngagement(db, profile.TrainerId, user.UserId, "ASR-SVC-7",
                ApplicationServices.QuestionWriter, EngagementStatuses.Cancelled, null);
            await db.SaveChangesAsync();
        }

        var home = await GetAsync(trainer, "/api/v1/me/home");
        var services = home.GetProperty("services");

        Assert.Equal(3, services.GetProperty("programs").GetInt32());
        Assert.Equal(2, services.GetProperty("consultations").GetInt32());
        Assert.Equal(1, services.GetProperty("contentDevelopment").GetInt32());
        // A service with nothing delivered is a real zero, sent as one.
        Assert.Equal(0, services.GetProperty("questionWriting").GetInt32());
        // The older single figure stays, and agrees with the programmes card.
        Assert.Equal(3, home.GetProperty("programsCount").GetInt32());
    }

    [Fact]
    public async Task A_person_with_no_trainer_file_has_every_service_count_at_zero()
    {
        using var newcomer = await SignInAsync("cap09-services-none", "قادم جديد", null);

        var services = (await GetAsync(newcomer, "/api/v1/me/home")).GetProperty("services");

        Assert.Equal(0, services.GetProperty("programs").GetInt32());
        Assert.Equal(0, services.GetProperty("consultations").GetInt32());
        Assert.Equal(0, services.GetProperty("contentDevelopment").GetInt32());
        Assert.Equal(0, services.GetProperty("questionWriting").GetInt32());
    }

    [Fact]
    public async Task Only_a_trainer_whose_data_Expert_Hub_never_received_is_asked_to_complete_it()
    {
        /*
         * BUG-072 (J-01) — «أكمل بيانات ملفك» kept appearing. The page asked
         * anybody with no Expert Hub trainer file, so a person holding only the
         * baseline role was asked too, and a trainer who had already given the
         * platform their data (a submitted application) was asked forever,
         * because no trainer file exists until an agreement is activated.
         *
         * Asked: holds the trainer role (granted from the Academy's record,
         * P-234), has no trainer file AND has never submitted an application.
         */
        using var fromAcademy = await SignInAsync("cap09-complete-ask", "مدرب من الأكاديمية", RoleCode.Trainer);
        using var drafted = await SignInAsync("cap09-complete-draft", "مدرب لديه مسودة", RoleCode.Trainer);
        await SeedApplicationAsync("cap09-complete-draft", ApplicationStatuses.Draft);
        using var submitted = await SignInAsync("cap09-complete-done", "مدرب قدّم", RoleCode.Trainer);
        await SeedApplicationAsync("cap09-complete-done", ApplicationStatuses.UnderReview);
        using var individual = await SignInAsync("cap09-complete-none", "مستخدم", null);
        using var accredited = await SignInAsync("cap09-complete-file", "مدرب معتمد", RoleCode.Trainer);
        await SeedApplicationAsync("cap09-complete-file", ApplicationStatuses.Active);
        await using (var db = _database.CreateContext())
        {
            var user = await db.Users.SingleAsync(u => u.ExternalIdentityId == "cap09-complete-file");
            var application = await db.Applications.SingleAsync(a => a.ApplicantUserId == user.UserId);
            db.TrainerProfiles.Add(NewProfile(user.UserId, application.ApplicationId));
            await db.SaveChangesAsync();
        }

        static bool Asked(JsonElement home) => home.GetProperty("profileCompletionRequired").GetBoolean();

        Assert.True(Asked(await GetAsync(fromAcademy, "/api/v1/me/home")));
        // A draft never reached the platform: still incomplete.
        Assert.True(Asked(await GetAsync(drafted, "/api/v1/me/home")));
        Assert.False(Asked(await GetAsync(submitted, "/api/v1/me/home")));
        Assert.False(Asked(await GetAsync(individual, "/api/v1/me/home")));
        Assert.False(Asked(await GetAsync(accredited, "/api/v1/me/home")));
    }

    private static void AddEngagement(
        ExpertHubDbContext db, Guid trainerId, Guid userId, string reference, string serviceType,
        string status, Guid? fastPlanId)
    {
        var (request, _) = AddRequest(db, reference, userId);
        request.ServiceType = serviceType;
        if (fastPlanId is { } plan)
        {
            request.FormValues = JsonSerializer.Serialize(new { fastPlanId = plan.ToString() });
        }
        var offer = new AssignmentOffer
        {
            OfferId = Guid.NewGuid(),
            SlotId = db.AssignmentSlots.Local.Single(s => s.RequestId == request.RequestId).SlotId,
            TrainerId = trainerId,
            Status = OfferStatuses.Accepted,
            Currency = "SAR",
            SentAt = DateTime.UtcNow.AddDays(-2),
        };
        db.AssignmentOffers.Add(offer);
        db.Engagements.Add(new Engagement
        {
            EngagementId = Guid.NewGuid(),
            OfferId = offer.OfferId,
            TrainerId = trainerId,
            SlotId = offer.SlotId,
            Status = status,
            ConfirmedAt = DateTime.UtcNow,
        });
    }

    private static TrainerProfile NewProfile(Guid userId, Guid applicationId) => new()
    {
        TrainerId = Guid.NewGuid(),
        UserId = userId,
        ApplicationId = applicationId,
        FileStatus = TrainerFileStatuses.Active,
        VisibilityConsent = false,
        CreatedAt = DateTime.UtcNow,
    };

    private static (AssignmentRequest Request, AssignmentSlot Slot) AddRequest(
        ExpertHubDbContext db, string reference, Guid createdBy)
    {
        var request = new AssignmentRequest
        {
            RequestId = Guid.NewGuid(),
            Reference = reference,
            ServiceType = "training",
            RequestType = "تنفيذ برنامج تدريبي",
            CentreId = "centre-1",
            ResponsibleEmployee = "موظف المركز",
            RequiredHeadcount = 1,
            Status = "matching",
            FormValues = JsonSerializer.Serialize(new { programName = $"برنامج {reference}" }),
            CreatedBy = createdBy,
            CreatedAt = DateTime.UtcNow,
        };
        var slot = new AssignmentSlot
        {
            SlotId = Guid.NewGuid(), RequestId = request.RequestId, SlotNumber = 1, FastSyncState = "none",
        };
        db.AssignmentRequests.Add(request);
        db.AssignmentSlots.Add(slot);
        return (request, slot);
    }

    private static AssignmentOffer AddOffer(
        ExpertHubDbContext db, Guid trainerId, Guid userId, string reference, string status,
        DateTime? dueAt)
    {
        var (_, slot) = AddRequest(db, reference, userId);
        var offer = new AssignmentOffer
        {
            OfferId = Guid.NewGuid(),
            SlotId = slot.SlotId,
            TrainerId = trainerId,
            Status = status,
            Currency = "SAR",
            SentAt = DateTime.UtcNow.AddDays(-1),
            ResponseDueAt = dueAt,
        };
        db.AssignmentOffers.Add(offer);
        return offer;
    }

    private static void AddEngagementWithMaterial(
        ExpertHubDbContext db, Guid trainerId, Guid userId, string reference, string engagementStatus,
        string materialStatus)
    {
        var offer = AddOffer(db, trainerId, userId, reference, OfferStatuses.Accepted, null);
        var engagement = new Engagement
        {
            EngagementId = Guid.NewGuid(),
            OfferId = offer.OfferId,
            TrainerId = trainerId,
            SlotId = offer.SlotId,
            Status = engagementStatus,
            ConfirmedAt = DateTime.UtcNow,
        };
        db.Engagements.Add(engagement);
        db.MaterialSubmissions.Add(new MaterialSubmission
        {
            SubmissionId = Guid.NewGuid(),
            EngagementId = engagement.EngagementId,
            Kind = "training-material",
            Status = materialStatus,
            FastSyncState = "none",
            OpenedAt = DateTime.UtcNow,
        });
    }

    /* ── the seeded definitions ────────────────────────────────────────────── */

    [Fact]
    public async Task Every_metric_definition_ships_without_a_formula()
    {
        await using var db = _database.CreateContext();
        var metrics = await db.MetricDefinitions.ToListAsync();
        Assert.Equal(5, metrics.Count);
        // ⚠️ `DM-GAP-09`/`Q26` — §8.9 writes no formulas, so none is stored.
        // A row that acquired one would mean somebody invented it.
        Assert.All(metrics, m => Assert.Null(m.Formula));
        Assert.All(metrics, m => Assert.NotEqual("CAP-09", m.SourceCapability));

        // Four dashboards, one per role §8.9 names, and only two carry tiles.
        var dashboards = await db.Dashboards.ToListAsync();
        Assert.Equal(4, dashboards.Count);
        Assert.Equal(4, dashboards.Select(d => d.RoleId).Distinct().Count());
        var placements = await db.DashboardMetrics.ToListAsync();
        Assert.Equal(2, placements.Select(p => p.DashboardId).Distinct().Count());
    }

    /* ── helpers ───────────────────────────────────────────────────────────── */

    /// <summary>
    /// One application belonging to <paramref name="subject"/>, creating the
    /// applicant if they have never signed in — the dashboard counts
    /// applications, and most of them belong to people who are not the caller.
    /// </summary>
    private async Task SeedApplicationAsync(string subject, string status)
    {
        await using var db = _database.CreateContext();
        var user = await db.Users.FirstOrDefaultAsync(u => u.ExternalIdentityId == subject);
        if (user is null)
        {
            user = new AppUser
            {
                UserId = Guid.NewGuid(),
                ExternalIdentityId = subject,
                Email = $"{subject}@example.invalid",
                FullNameAr = subject,
                FullNameEn = subject,
                PreferredCommunicationLanguage = "ar",
                PreferredUiLanguage = "ar",
                CreatedAt = DateTime.UtcNow,
            };
            db.Users.Add(user);
        }
        db.Applications.Add(new Application
        {
            ApplicationId = Guid.NewGuid(),
            ApplicantUserId = user.UserId,
            SchemaVersion = FormSchemaVersions.Current,
            Reference = status == ApplicationStatuses.Draft
                ? null
                : $"EH-2026-{Random.Shared.Next(10000, 99999)}",
            Status = status,
            Origin = ApplicationOrigins.SelfService,
            CreatedAt = DateTime.UtcNow,
            SubmittedAt = status == ApplicationStatuses.Draft ? null : DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow,
        });
        await db.SaveChangesAsync();
    }

    private static int ValueOf(JsonElement dashboard, string metricId) =>
        dashboard.GetProperty("metrics").EnumerateArray()
            .Single(m => m.GetProperty("id").GetString() == metricId)
            .GetProperty("value").GetInt32();

    private async Task<HttpClient> SignInAsync(string subject, string name, RoleCode? platformRole)
    {
        var client = TestOidc.CreateClient(_configured!);
        await TestOidc.SignInAsync(
            client, _tokenEndpoint,
            platformRole is null ? "unmapped" : "fa-staff",
            subject: subject, displayName: name);
        if (platformRole is { } granted)
        {
            await using var db = _database.CreateContext();
            var user = await db.Users.SingleAsync(u => u.ExternalIdentityId == subject);
            var roleRow = await db.Roles.SingleAsync(r => r.Code == granted);
            db.UserRoles.Add(new UserRole
            {
                UserRoleId = Guid.NewGuid(),
                UserId = user.UserId,
                RoleId = roleRow.RoleId,
                AssignedBy = user.UserId,
                AssignedAt = DateTime.UtcNow,
            });
            await db.SaveChangesAsync();
        }
        return client;
    }

    private static async Task<JsonElement> GetAsync(HttpClient client, string path)
    {
        var response = await client.GetAsync(path);
        var payload = await response.Content.ReadAsStringAsync();
        Assert.True(response.StatusCode == HttpStatusCode.OK,
            $"Expected 200 from {path}, got {(int)response.StatusCode}: {payload}");
        return JsonSerializer.Deserialize<JsonElement>(payload);
    }
}
