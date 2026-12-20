using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ExpertHub.Core.Domain;
using ExpertHub.Infrastructure.Integration;
using ExpertHub.Infrastructure.Notifications;
using ExpertHub.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace ExpertHub.Api.Tests;

/// <summary>
/// BE-05 — CAP-07 held to its four structural rules on a real database:
/// capabilities emit and know nothing (`BR-0703`), both channels fire
/// together and independently (`BR-0702`), only approved bilingual templates
/// route (`BR-0701`), and every send is one language from the recipient's
/// own field (`BR-0707`) — with the email riding BE-04's outbox.
/// </summary>
public sealed class NotificationTests
    : IClassFixture<WebApplicationFactory<Program>>, IAsyncLifetime, IDisposable
{
    private readonly WebApplicationFactory<Program> _factory;
    private readonly LocalDbFixture _database = new();
    private readonly TestOidc.FakeTokenEndpoint _tokenEndpoint = new();

    private WebApplicationFactory<Program>? _configured;
    private HttpClient _client = null!;

    public NotificationTests(WebApplicationFactory<Program> factory) => _factory = factory;

    public async Task InitializeAsync()
    {
        await _database.InitializeAsync();
        // The signed-in internal user is a bootstrap administrator, so the
        // BR-0704 gate opens for them (P-181's persisted grant).
        _configured = TestOidc.Configure(
            _factory,
            _tokenEndpoint,
            ("ConnectionStrings:ExpertHub", _database.ConnectionString),
            ("Access:BootstrapAdministrators", TestOidc.Subject));
        _client = TestOidc.CreateClient(_configured);
    }

    public async Task DisposeAsync()
    {
        _configured?.Dispose();
        await _database.DisposeAsync();
    }

    public void Dispose() => _tokenEndpoint.Dispose();

    private Task<JsonElement> SignInAdministratorAsync() =>
        TestOidc.SignInAsync(_client, _tokenEndpoint, "fa-staff");

    /* ── the gate ──────────────────────────────────────────────────────────── */

    [Fact]
    public async Task The_notification_surface_denies_anonymous_callers()
    {
        foreach (var path in new[]
        {
            "/api/v1/internal/notifications/matrix",
            "/api/v1/internal/notifications/log",
            "/api/v1/internal/sla",
        })
        {
            var response = await _client.GetAsync(path);
            Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        }
    }

    /* ── the catalogue and the gaps, served as such ────────────────────────── */

    [Fact]
    public async Task The_matrix_serves_the_owners_email_matrix_seeded_and_routed()
    {
        await SignInAdministratorAsync();
        var matrix = await GetJsonAsync("/api/v1/internal/notifications/matrix");

        var events = matrix.GetProperty("events").EnumerateArray().ToArray();
        // UAT `BUG-080` added EV-0517, its template E-079 and its routing row.
        Assert.Equal(51, events.Length);
        Assert.All(events, e =>
            Assert.False(string.IsNullOrWhiteSpace(e.GetProperty("source").GetString())));

        // P-372 — every Notion row is a template; every event the platform can
        // raise and Notion addresses is routed to an approved one.
        var templates = matrix.GetProperty("templates").EnumerateArray().ToArray();
        Assert.Equal(73, templates.Length);
        var rows = matrix.GetProperty("rows").EnumerateArray().ToArray();
        Assert.Equal(46, rows.Length);
        var known = matrix.GetProperty("knownPlaceholders").EnumerateArray()
            .Select(p => p.GetString()).ToHashSet();
        Assert.Equal(16, known.Count);
        foreach (var row in rows)
        {
            var template = templates.Single(t =>
                t.GetProperty("templateId").GetString() == row.GetProperty("templateId").GetString());
            Assert.Equal("approved", template.GetProperty("status").GetString());
            // A routed template only uses words the dispatcher can fill.
            Assert.All(template.GetProperty("placeholders").EnumerateArray(),
                p => Assert.Contains(p.GetString(), known));
        }
        Assert.Equal("unapproved", matrix.GetProperty("modelStatus").GetString());
        Assert.True(matrix.GetProperty("canManageTemplates").GetBoolean());
    }

    /* ── BR-0701/BR-0704 — the template lifecycle ──────────────────────────── */

    [Fact]
    public async Task A_template_routes_only_approved_and_editing_unroutes_it()
    {
        await SignInAdministratorAsync();

        // Draft: saving succeeds, approving the incomplete half does not.
        var draft = await PostJsonAsync("/api/v1/internal/notifications/templates", new
        {
            code = "TPL-TEST-OFFER",
            subjectAr = "عرض إسناد: {{programName}}",
            subjectEn = "",
            bodyAr = "مرحبًا {{recipientName}}، لديك عرض إسناد.",
            bodyEn = "",
        });
        var template = draft.GetProperty("templates").EnumerateArray()
            .Single(t => t.GetProperty("code").GetString() == "TPL-TEST-OFFER");
        var templateId = template.GetProperty("templateId").GetString()!;
        Assert.Equal("draft", template.GetProperty("status").GetString());
        Assert.Equal(1, template.GetProperty("version").GetInt32());

        var incomplete = await _client.PostAsync(
            $"/api/v1/internal/notifications/templates/{templateId}/approve", null);
        Assert.Equal(HttpStatusCode.BadRequest, incomplete.StatusCode);

        // A draft cannot be routed (BR-0701).
        var draftRoute = await _client.PostAsJsonAsync(
            "/api/v1/internal/notifications/matrix/EV-0502/routing",
            new { templateId, audience = new[] { "record_subject" } });
        Assert.Equal(HttpStatusCode.BadRequest, draftRoute.StatusCode);

        // Complete both languages → approve → route.
        await PostJsonAsync($"/api/v1/internal/notifications/templates/{templateId}", new
        {
            code = "TPL-TEST-OFFER",
            subjectAr = "عرض إسناد: {{programName}}",
            subjectEn = "Assignment offer: {{programName}}",
            bodyAr = "مرحبًا {{recipientName}}، لديك عرض إسناد.",
            bodyEn = "Hello {{recipientName}}, you have an assignment offer.",
        });
        var approved = await PostJsonAsync(
            $"/api/v1/internal/notifications/templates/{templateId}/approve", null);
        Assert.Equal(
            "approved",
            approved.GetProperty("templates").EnumerateArray()
                .Single(t => t.GetProperty("templateId").GetString() == templateId)
                .GetProperty("status").GetString());

        var routed = await PostJsonAsync(
            "/api/v1/internal/notifications/matrix/EV-0502/routing",
            new { templateId, audience = new[] { "record_subject", "staff" } });
        var row = routed.GetProperty("rows").EnumerateArray()
            .Single(r => r.GetProperty("eventCode").GetString() == "EV-0502");
        Assert.Equal("routed", row.GetProperty("status").GetString());
        Assert.True(row.GetProperty("isActive").GetBoolean());

        // Editing the approved wording returns it to draft AND unroutes the
        // row — the approval was of the wording, and the wording changed.
        var edited = await PostJsonAsync($"/api/v1/internal/notifications/templates/{templateId}", new
        {
            code = "TPL-TEST-OFFER",
            subjectAr = "عرض إسناد محدث",
            subjectEn = "Updated assignment offer",
            bodyAr = "نص جديد.",
            bodyEn = "New wording.",
        });
        var reverted = edited.GetProperty("templates").EnumerateArray()
            .Single(t => t.GetProperty("templateId").GetString() == templateId);
        Assert.Equal("draft", reverted.GetProperty("status").GetString());
        Assert.Equal(3, reverted.GetProperty("version").GetInt32());
        Assert.DoesNotContain(edited.GetProperty("rows").EnumerateArray(),
            r => r.GetProperty("eventCode").GetString() == "EV-0502");
    }

    /* ── P-404 — the وصل stage is the frame, not the wording ──────────────── */

    [Fact]
    public void The_seed_gives_the_35_wasl_emails_of_the_notion_matrix_their_stage()
    {
        // Notion «Email Notification Matrix», columns «هوية الإيميل» and
        // «مرحلة وصل», read 2026-12-17.
        var expected = new Dictionary<string, string>
        {
            ["E-021"] = "welcome", ["E-024"] = "welcome", ["E-026"] = "welcome", ["E-028"] = "welcome",
            ["E-031"] = "welcome", ["E-032"] = "welcome", ["E-033"] = "welcome", ["E-034"] = "welcome",
            ["E-035"] = "welcome", ["E-036"] = "welcome", ["E-037"] = "welcome", ["E-073"] = "welcome",
            ["E-074"] = "welcome",
            ["E-038"] = "prepare", ["E-061"] = "prepare", ["E-062"] = "prepare", ["E-068"] = "prepare",
            ["E-070"] = "prepare",
            ["E-042"] = "launch", ["E-043"] = "launch", ["E-044"] = "launch", ["E-046"] = "launch",
            ["E-047"] = "launch", ["E-052"] = "launch", ["E-054"] = "launch", ["E-055"] = "launch",
            ["E-071"] = "launch", ["E-076"] = "launch", ["E-077"] = "launch",
            ["E-040"] = "advance", ["E-053"] = "advance", ["E-056"] = "advance", ["E-059"] = "advance",
            ["E-063"] = "advance", ["E-075"] = "advance",
        };
        var seeded = EmailMatrixSeedData.Templates
            .Where(t => t.BrandStage is not null)
            .ToDictionary(t => t.Code, t => t.BrandStage!);
        Assert.Equal(expected.OrderBy(p => p.Key), seeded.OrderBy(p => p.Key));
    }

    [Fact]
    public async Task Changing_only_the_stage_keeps_the_approval_the_version_and_the_routing()
    {
        await SignInAdministratorAsync();
        var matrix = await GetJsonAsync("/api/v1/internal/notifications/matrix");
        var before = matrix.GetProperty("templates").EnumerateArray()
            .Single(t => t.GetProperty("code").GetString() == "E-021");
        var templateId = before.GetProperty("templateId").GetString()!;
        Assert.Equal("welcome", before.GetProperty("brandStage").GetString());
        var routedBefore = matrix.GetProperty("rows").EnumerateArray()
            .Count(r => r.GetProperty("templateId").GetString() == templateId);
        Assert.True(routedBefore > 0);

        object Save(string? stage) => new
        {
            code = "E-021",
            subjectAr = before.GetProperty("subjectAr").GetString(),
            subjectEn = before.GetProperty("subjectEn").GetString(),
            bodyAr = before.GetProperty("bodyAr").GetString(),
            bodyEn = before.GetProperty("bodyEn").GetString(),
            brandStage = stage,
        };

        var moved = await PostJsonAsync($"/api/v1/internal/notifications/templates/{templateId}", Save("meet"));
        var after = moved.GetProperty("templates").EnumerateArray()
            .Single(t => t.GetProperty("templateId").GetString() == templateId);
        Assert.Equal("meet", after.GetProperty("brandStage").GetString());
        Assert.Equal("approved", after.GetProperty("status").GetString());
        Assert.Equal(before.GetProperty("version").GetInt32(), after.GetProperty("version").GetInt32());
        Assert.Equal(routedBefore, moved.GetProperty("rows").EnumerateArray()
            .Count(r => r.GetProperty("templateId").GetString() == templateId));

        // Back to the Academy's frame: a null stage.
        var unified = await PostJsonAsync($"/api/v1/internal/notifications/templates/{templateId}", Save(null));
        Assert.Equal(JsonValueKind.Null, unified.GetProperty("templates").EnumerateArray()
            .Single(t => t.GetProperty("templateId").GetString() == templateId)
            .GetProperty("brandStage").ValueKind);

        var unknown = await _client.PostAsJsonAsync(
            $"/api/v1/internal/notifications/templates/{templateId}", Save("not-a-stage"));
        Assert.Equal(HttpStatusCode.BadRequest, unknown.StatusCode);
    }

    [Fact]
    public async Task Routing_validates_the_event_the_audience_and_the_placeholders()
    {
        await SignInAdministratorAsync();

        var unknownEvent = await _client.PostAsJsonAsync(
            "/api/v1/internal/notifications/matrix/EV-9999/routing",
            new { templateId = Guid.NewGuid().ToString(), audience = new[] { "staff" } });
        Assert.Equal(HttpStatusCode.NotFound, unknownEvent.StatusCode);

        var unknownPlaceholder = await _client.PostAsJsonAsync(
            "/api/v1/internal/notifications/templates",
            new { code = "TPL-BAD", subjectAr = "س", subjectEn = "s", bodyAr = "{{notAThing}}", bodyEn = "x" });
        Assert.Equal(HttpStatusCode.BadRequest, unknownPlaceholder.StatusCode);

        // An unrouted row has nothing to pause.
        var pause = await _client.PostAsJsonAsync(
            "/api/v1/internal/notifications/matrix/EV-0502/active", new { isActive = false });
        Assert.Equal(HttpStatusCode.Conflict, pause.StatusCode);
    }

    [Fact]
    public async Task A_non_administrator_internal_session_cannot_manage_templates()
    {
        // Internal by claim mapping, but holding no USER_ROLE row — BR-0704
        // is decided from the platform's own table (P-181), not the session.
        using var plain = TestOidc.Configure(
            _factory,
            _tokenEndpoint,
            ("ConnectionStrings:ExpertHub", _database.ConnectionString));
        var client = TestOidc.CreateClient(plain);
        await TestOidc.SignInAsync(client, _tokenEndpoint, "fa-staff");

        // P-190 — with feature-level permissions the refusal comes EARLIER
        // and is stronger: holding no `USER_ROLE` row means holding no
        // feature, so the matrix itself (`F-0702`) is refused, not just the
        // template write (`F-0703`). Internal-by-claim opens nothing.
        var matrixResponse = await client.GetAsync("/api/v1/internal/notifications/matrix");
        Assert.Equal(HttpStatusCode.Forbidden, matrixResponse.StatusCode);

        var refused = await client.PostAsJsonAsync(
            "/api/v1/internal/notifications/templates",
            new { code = "TPL-X", subjectAr = "س", subjectEn = "s", bodyAr = "ن", bodyEn = "b" });
        Assert.Equal(HttpStatusCode.Forbidden, refused.StatusCode);
    }

    /* ── BR-0705 — the SLA console ─────────────────────────────────────────── */

    [Fact]
    public async Task The_sla_matrix_serves_six_cited_rows_and_is_the_one_write_path()
    {
        await SignInAdministratorAsync();
        var rows = (await GetJsonAsync("/api/v1/internal/sla")).EnumerateArray().ToArray();
        Assert.Equal(6, rows.Length);

        // The three kinds of deadline, each shaped exactly as the union says.
        var offer = rows.Single(r => r.GetProperty("slaId").GetString() == "SLA-0501");
        Assert.Equal("fixed", offer.GetProperty("status").GetString());
        Assert.Equal(3, offer.GetProperty("duration").GetInt32());

        var agreement = rows.Single(r => r.GetProperty("slaId").GetString() == "SLA-0301");
        Assert.Equal("record-derived", agreement.GetProperty("status").GetString());
        Assert.False(agreement.TryGetProperty("duration", out _));
        Assert.Equal(
            new[] { 90, 30, 5 },
            agreement.GetProperty("reminderOffsets").EnumerateArray().Select(o => o.GetInt32()).ToArray());

        var screening = rows.Single(r => r.GetProperty("slaId").GetString() == "SLA-0202");
        Assert.Equal("undefined-duration", screening.GetProperty("status").GetString());
        Assert.False(screening.TryGetProperty("reminderOffsets", out _));

        // Setting the undefined screening deadline — DM-GAP-10 closing for one
        // row, through the only write path a deadline has.
        var invalid = await _client.PostAsJsonAsync("/api/v1/internal/sla/SLA-0202", new
        {
            kind = "fixed", duration = 5, unit = "business-days", reminderOffsets = new[] { 5 },
        });
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode); // reminder >= duration

        var updated = await PostJsonAsync("/api/v1/internal/sla/SLA-0202", new
        {
            kind = "fixed", duration = 5, unit = "business-days", reminderOffsets = new[] { 2 },
        });
        var fixedRow = updated.EnumerateArray()
            .Single(r => r.GetProperty("slaId").GetString() == "SLA-0202");
        Assert.Equal("fixed", fixedRow.GetProperty("status").GetString());
        Assert.Equal(5, fixedRow.GetProperty("duration").GetInt32());

        var missing = await _client.PostAsJsonAsync("/api/v1/internal/sla/SLA-9999", new
        {
            kind = "reminders-only", reminderOffsets = new[] { 7 },
        });
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
    }

    /* ── the dispatcher — the rules in motion ──────────────────────────────── */

    [Fact]
    public async Task A_raise_fires_both_channels_per_recipient_in_their_own_language()
    {
        var (trainer, staff) = await SeedRecipientsAsync();
        var templateId = await SeedApprovedTemplateAsync();
        await SeedRoutingAsync("EV-0501", templateId, """["record_subject","staff"]""");

        Guid outboxEntityForTrainer;
        await using (var db = _database.CreateContext())
        {
            var dispatcher = new NotificationDispatcher(db, new IntegrationHub(db));
            var outcome = await dispatcher.RaiseAsync(
                "EV-0501",
                new NotificationEventContext(
                    SourceEntityId: Guid.NewGuid(),
                    RecordSubjectUserId: trainer),
                new Dictionary<string, string> { ["programName"] = "برنامج القيادة" });
            await db.SaveChangesAsync();

            Assert.True(outcome.Routed);
            Assert.Equal(2, outcome.RecipientCount);

            // BR-0702 channel 1: one in-platform row per recipient, already
            // delivered. BR-0707: each in their own language.
            var inPlatform = await db.NotificationLog
                .Where(l => l.Channel == "in-platform").ToListAsync();
            Assert.Equal(2, inPlatform.Count);
            Assert.All(inPlatform, l => Assert.Equal("success", l.SendStatus));
            Assert.Equal("ar", inPlatform.Single(l => l.RecipientUserId == trainer).Language);
            Assert.Equal("en", inPlatform.Single(l => l.RecipientUserId == staff).Language);

            // BR-0702 channel 2: the emails ride the outbox, rendered at
            // dispatch — Arabic for the trainer, with both the caller's
            // placeholder and the dispatcher's own recipientName resolved.
            var queued = await db.OutboxMessages
                .Where(m => m.SystemCode == IntegrationSystems.EmailGateway).ToListAsync();
            Assert.Equal(2, queued.Count);
            Assert.All(queued, m => Assert.Equal("pending", m.Status));
            var trainerMail = queued.Single(m => m.Payload.Contains("مرحبًا"));
            Assert.Contains("برنامج القيادة", trainerMail.Payload, StringComparison.Ordinal);
            Assert.Contains("سارة", trainerMail.Payload, StringComparison.Ordinal);
            outboxEntityForTrainer = trainerMail.EntityId;
        }

        // The gateway resolves the sends: one failure first (US-0705's whole
        // point — visible, with its reason), then success on the retry.
        var services = new ServiceCollection();
        services.AddDbContext<ExpertHubDbContext>(o => o.UseSqlServer(_database.ConnectionString));
        await using var provider = services.BuildServiceProvider();
        var gateway = new FakeEmailGateway(
            IntegrationAttemptResult.Failure("صندوق المستلم ممتلئ."),
            IntegrationAttemptResult.Success(),
            IntegrationAttemptResult.Success());
        var channel = new NotificationEmailChannel(
            gateway, provider.GetRequiredService<IServiceScopeFactory>());
        // BE-17 — the publisher sends through the router now, which picks the
        // channel by system code rather than taking whichever one DI handed it.
        var router = new ChannelRouter([channel]);

        await using (var db = _database.CreateContext())
        {
            var now = DateTime.UtcNow;
            await OutboxPublisher.PublishDueAsync(db, router, now, CancellationToken.None);
            await OutboxPublisher.PublishDueAsync(db, router, now.AddMinutes(5), CancellationToken.None);

            var emailRows = await db.NotificationLog
                .Where(l => l.Channel == "email").OrderBy(l => l.SentAt).ToListAsync();
            Assert.Equal(3, emailRows.Count);
            var failed = emailRows.Single(l => l.SendStatus == "failure");
            Assert.Equal("صندوق المستلم ممتلئ.", failed.FailureReason);
            Assert.Equal(2, emailRows.Count(l => l.SendStatus == "success"));

            // P-404 — the template's وصل stage rode the outbox to the gateway.
            Assert.Equal(3, gateway.Sent.Count);
            Assert.All(gateway.Sent, m => Assert.Equal(EmailBrandStages.Launch, m.BrandStage));

            // And the queue drained: both published, the failed one retried.
            Assert.Equal(0, await db.OutboxMessages.CountAsync(m => m.Status == "pending"));
            Assert.True(await db.OutboxMessages.AnyAsync(
                m => m.EntityId == outboxEntityForTrainer && m.Status == "published"));
        }
    }

    [Fact]
    public async Task A_seeded_matrix_email_reaches_its_recipient_in_notions_words()
    {
        // P-372 — no test routing: the seeded row and template do the work.
        var (trainer, staff) = await SeedRecipientsAsync();
        await using var db = _database.CreateContext();
        var dispatcher = new NotificationDispatcher(db, new IntegrationHub(db));

        // E-019 — the applicant (Arabic) hears the post-interview rejection.
        var outcome = await dispatcher.RaiseAsync(
            "EV-0210",
            new NotificationEventContext(SourceEntityId: Guid.NewGuid(), RecordSubjectUserId: trainer),
            new Dictionary<string, string> { ["reasonText"] = "سبب" });
        // E-046 — the English reader gets the `@en` wording of the reason.
        await dispatcher.RaiseAsync(
            "EV-0507",
            new NotificationEventContext(SourceEntityId: Guid.NewGuid(), RecordSubjectUserId: staff),
            new Dictionary<string, string> { ["reasonText"] = "قرار إداري", ["reasonText@en"] = "Administrative decision" });
        await db.SaveChangesAsync();

        Assert.True(outcome.Routed);
        var arabic = await db.NotificationLog.SingleAsync(l => l.EventCode == "EV-0210" && l.Channel == "in-platform");
        Assert.Equal(trainer, arabic.RecipientUserId);
        Assert.Equal("E-019", arabic.TemplateCode);
        Assert.Equal("نتيجة ما بعد المقابلة", arabic.Subject);
        var english = await db.NotificationLog.SingleAsync(l => l.EventCode == "EV-0507" && l.Channel == "in-platform");
        Assert.Equal("Engagement De-linked", english.Subject);
        Assert.Contains("Reason: Administrative decision.", english.Body, StringComparison.Ordinal);
    }

    [Fact]
    public async Task An_unrouted_event_notifies_nobody_and_loses_nothing()
    {
        await using var db = _database.CreateContext();
        var dispatcher = new NotificationDispatcher(db, new IntegrationHub(db));

        // DM-GAP-08's reality: every event starts unrouted, so a raise is a
        // no-op — never an exception a business transaction trips over.
        var outcome = await dispatcher.RaiseAsync(
            "EV-0502",
            new NotificationEventContext(RecordSubjectUserId: Guid.NewGuid()),
            new Dictionary<string, string>());
        await db.SaveChangesAsync();

        Assert.False(outcome.Routed);
        Assert.Equal(0, outcome.RecipientCount);
        Assert.False(await db.NotificationLog.AnyAsync());
        Assert.False(await db.OutboxMessages.AnyAsync());
    }

    [Fact]
    public async Task The_notification_log_is_append_only()
    {
        var (trainer, _) = await SeedRecipientsAsync();
        var entry = new NotificationLogEntry
        {
            LogId = Guid.NewGuid(),
            EventCode = "EV-0101",
            RecipientUserId = trainer,
            Channel = "email",
            Language = "ar",
            TemplateCode = "TPL-ANY",
            TemplateVersion = 1,
            SendStatus = "failure",
            FailureReason = "timeout",
            SentAt = DateTime.UtcNow,
        };
        await using (var db = _database.CreateContext())
        {
            db.AppendNotificationLog(entry);
            await db.SaveChangesAsync();
        }

        await using (var check = _database.CreateContext())
        {
            check.Attach(entry);
            entry.SendStatus = "success";
            var refused = await Assert.ThrowsAsync<InvalidOperationException>(
                () => check.SaveChangesAsync());
            Assert.Contains("append-only", refused.Message, StringComparison.Ordinal);
        }
    }

    [Fact]
    public async Task The_log_narrows_to_a_date_range_of_Riyadh_days()
    {
        // RUN-023 — the log had no date filter.
        var (trainer, _) = await SeedRecipientsAsync();
        await using (var db = _database.CreateContext())
        {
            foreach (var (code, sentAt) in new[]
            {
                ("EV-0101", new DateTime(2026, 10, 1, 20, 0, 0, DateTimeKind.Utc)), // 1 Oct 23:00 Riyadh
                ("EV-0102", new DateTime(2026, 10, 1, 21, 30, 0, DateTimeKind.Utc)), // 2 Oct 00:30 Riyadh
                ("EV-0103", new DateTime(2026, 9, 30, 20, 59, 0, DateTimeKind.Utc)), // 30 Sep 23:59 Riyadh
            })
            {
                db.AppendNotificationLog(new NotificationLogEntry
                {
                    LogId = Guid.NewGuid(),
                    EventCode = code,
                    RecipientUserId = trainer,
                    Channel = "in-platform",
                    Language = "ar",
                    TemplateCode = "TPL-ANY",
                    TemplateVersion = 1,
                    SendStatus = "success",
                    SentAt = sentAt,
                });
            }
            await db.SaveChangesAsync();
        }
        await SignInAdministratorAsync();

        var oneDay = await GetJsonAsync("/api/v1/internal/notifications/log?from=2026-10-01&to=2026-10-01");
        Assert.Equal(
            "EV-0101",
            Assert.Single(oneDay.EnumerateArray()).GetProperty("eventCode").GetString());

        var fromOnly = await GetJsonAsync("/api/v1/internal/notifications/log?from=2026-10-01");
        Assert.Equal(2, fromOnly.GetArrayLength());
    }

    [Fact]
    public async Task The_log_names_each_event_from_the_catalogue_beside_its_code()
    {
        // P-395 — the log showed `EV-0101` alone; the name comes from the
        // event catalogue on the server, never derived by the client.
        var (trainer, _) = await SeedRecipientsAsync();
        string nameAr;
        string nameEn;
        await using (var db = _database.CreateContext())
        {
            var catalogued = await db.NotificationEvents.SingleAsync(e => e.EventCode == "EV-0101");
            nameAr = catalogued.NameAr;
            nameEn = catalogued.NameEn;
            db.AppendNotificationLog(new NotificationLogEntry
            {
                LogId = Guid.NewGuid(),
                EventCode = "EV-0101",
                RecipientUserId = trainer,
                Channel = "email",
                Language = "ar",
                TemplateCode = "TPL-ANY",
                TemplateVersion = 1,
                SendStatus = "success",
                SentAt = DateTime.UtcNow,
            });
            await db.SaveChangesAsync();
        }
        await SignInAdministratorAsync();

        var entry = Assert.Single((await GetJsonAsync("/api/v1/internal/notifications/log")).EnumerateArray());
        Assert.Equal("EV-0101", entry.GetProperty("eventCode").GetString());
        Assert.Equal(nameAr, entry.GetProperty("eventNameAr").GetString());
        Assert.Equal(nameEn, entry.GetProperty("eventNameEn").GetString());
        Assert.False(string.IsNullOrWhiteSpace(nameAr));
    }

    /* ── helpers ───────────────────────────────────────────────────────────── */

    private async Task<(Guid TrainerId, Guid StaffId)> SeedRecipientsAsync()
    {
        await using var db = _database.CreateContext();
        var trainer = new AppUser
        {
            UserId = Guid.NewGuid(),
            ExternalIdentityId = $"trainer-{Guid.NewGuid():N}",
            Email = "sara@trainers.test",
            FullNameAr = "سارة العتيبي",
            FullNameEn = "Sara Alotaibi",
            PreferredCommunicationLanguage = "ar",
            PreferredUiLanguage = "ar",
            IsActive = true,
            IsEmployee = false,
            CreatedAt = DateTime.UtcNow,
        };
        var staff = new AppUser
        {
            UserId = Guid.NewGuid(),
            ExternalIdentityId = $"staff-{Guid.NewGuid():N}",
            Email = "john@fa.test",
            FullNameAr = "جون ميلر",
            FullNameEn = "John Miller",
            // BR-0707 — the send follows this field, one language per person.
            PreferredCommunicationLanguage = "en",
            PreferredUiLanguage = "en",
            IsActive = true,
            IsEmployee = true,
            CreatedAt = DateTime.UtcNow,
        };
        db.Users.AddRange(trainer, staff);
        var staffRole = await db.Roles.SingleAsync(r => r.Code == RoleCode.Staff);
        db.UserRoles.Add(new UserRole
        {
            UserRoleId = Guid.NewGuid(),
            UserId = staff.UserId,
            RoleId = staffRole.RoleId,
            ScopeRef = null,
            AssignedBy = staff.UserId,
            AssignedAt = DateTime.UtcNow,
        });
        await db.SaveChangesAsync();
        return (trainer.UserId, staff.UserId);
    }

    private async Task<Guid> SeedApprovedTemplateAsync()
    {
        await using var db = _database.CreateContext();
        var author = new AppUser
        {
            UserId = Guid.NewGuid(),
            ExternalIdentityId = $"admin-{Guid.NewGuid():N}",
            Email = "admin@fa.test",
            FullNameAr = "مشرف النظام",
            FullNameEn = "System Administrator",
            PreferredCommunicationLanguage = "ar",
            PreferredUiLanguage = "ar",
            IsActive = true,
            IsEmployee = true,
            CreatedAt = DateTime.UtcNow,
        };
        db.Users.Add(author);
        var template = new NotificationTemplate
        {
            TemplateId = Guid.NewGuid(),
            Code = "TPL-ASSIGNMENT-OFFER",
            SubjectAr = "عرض إسناد: {{programName}}",
            SubjectEn = "Assignment offer: {{programName}}",
            BodyAr = "مرحبًا {{recipientName}}، لديك عرض لبرنامج {{programName}}.",
            BodyEn = "Hello {{recipientName}}, you have an offer for {{programName}}.",
            Placeholders = """["recipientName","programName"]""",
            Version = 1,
            BrandStage = EmailBrandStages.Launch,
            Status = TemplateStatuses.Approved,
            UpdatedAt = DateTime.UtcNow,
            UpdatedBy = author.UserId,
        };
        db.NotificationTemplates.Add(template);
        await db.SaveChangesAsync();
        return template.TemplateId;
    }

    private async Task SeedRoutingAsync(string eventCode, Guid templateId, string audienceJson)
    {
        await using var db = _database.CreateContext();
        // P-372 — the seeded routing gives way to the test's own.
        await db.NotificationMatrixRows.Where(r => r.EventCode == eventCode).ExecuteDeleteAsync();
        db.NotificationMatrixRows.Add(new NotificationMatrixRow
        {
            RowId = Guid.NewGuid(),
            EventCode = eventCode,
            TemplateId = templateId,
            Audience = audienceJson,
            IsActive = true,
        });
        await db.SaveChangesAsync();
    }

    private async Task<JsonElement> GetJsonAsync(string path)
    {
        var response = await _client.GetAsync(path);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadFromJsonAsync<JsonElement>();
    }

    private async Task<JsonElement> PostJsonAsync(string path, object? body)
    {
        var response = body is null
            ? await _client.PostAsync(path, null)
            : await _client.PostAsJsonAsync(path, body);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadFromJsonAsync<JsonElement>();
    }

    /// <summary>Scripted transport: resolves each send with the next queued result.</summary>
    private sealed class FakeEmailGateway : IEmailGateway
    {
        private readonly Queue<IntegrationAttemptResult> _results;

        public FakeEmailGateway(params IntegrationAttemptResult[] results) => _results = new(results);

        public List<EmailMessage> Sent { get; } = [];

        public bool IsConfigured => true;

        public Task<IntegrationAttemptResult> SendAsync(
            EmailMessage message,
            CancellationToken cancellationToken)
        {
            Sent.Add(message);
            return Task.FromResult(_results.Dequeue());
        }
    }
}
