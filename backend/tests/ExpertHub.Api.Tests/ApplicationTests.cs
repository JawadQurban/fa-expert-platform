using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ExpertHub.Core.Domain;
using ExpertHub.Infrastructure.Applications;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;

namespace ExpertHub.Api.Tests;

/// <summary>
/// BE-06 — CAP-01 held to its structural rules on a real database: the
/// DM-GAP-01 schema served verbatim, a reference at submission only
/// (`BR-0107`), one un-decided application (`BR-0101`), completeness against
/// the same schema rows the form renders (`BR-0105`), and add-service that
/// bypasses screening into a single decision (`BR-0110`/`BR-0112`) — with
/// submission and decisions raising CAP-07 events in the same transaction.
/// </summary>
public sealed class ApplicationTests
    : IClassFixture<WebApplicationFactory<Program>>, IAsyncLifetime, IDisposable
{
    private readonly WebApplicationFactory<Program> _factory;
    private readonly LocalDbFixture _database = new();
    private readonly TestOidc.FakeTokenEndpoint _tokenEndpoint = new();

    private WebApplicationFactory<Program>? _configured;
    private HttpClient _client = null!;

    public ApplicationTests(WebApplicationFactory<Program> factory) => _factory = factory;

    public async Task InitializeAsync()
    {
        await _database.InitializeAsync();
        _configured = TestOidc.Configure(
            _factory,
            _tokenEndpoint,
            ("ConnectionStrings:ExpertHub", _database.ConnectionString));
        _client = TestOidc.CreateClient(_configured);
    }

    public async Task DisposeAsync()
    {
        _configured?.Dispose();
        await _database.DisposeAsync();
    }

    public void Dispose() => _tokenEndpoint.Dispose();

    /// <summary>An applicant: authenticated, no mapped role — J-01's reality.</summary>
    private Task<JsonElement> SignInApplicantAsync() =>
        TestOidc.SignInAsync(_client, _tokenEndpoint, "unmapped");

    /* ── the schema, served verbatim ───────────────────────────────────────── */

    [Fact]
    public async Task A_historical_version_still_offers_every_legacy_domain()
    {
        /*
         * §10 — the 13 master-data values are hidden from NEW applications and
         * kept everywhere else. Each schema version carries its own frozen copy
         * of the options, so an application submitted on an earlier version
         * still renders the value its applicant actually chose. Nothing is
         * deleted, renamed or merged in the master list.
         */
        var historical = await (await _client.GetAsync(
                "/api/v1/applications/schema?version=dm-gap-01.2026-09-21"))
            .Content.ReadFromJsonAsync<JsonElement>();
        var options = historical.GetProperty("fields").EnumerateArray()
            .Single(f => f.GetProperty("id").GetString() == "domain")
            .GetProperty("options").EnumerateArray()
            .Select(o => o.GetProperty("value").GetString())
            .ToArray();

        Assert.Equal(147, options.Length);
        // The catch-all and the two tools a new applicant can no longer pick.
        Assert.Contains("dom-122", options);
        Assert.Contains("dom-032", options);
        Assert.Contains("dom-076", options);

        var current = await (await _client.GetAsync("/api/v1/applications/schema"))
            .Content.ReadFromJsonAsync<JsonElement>();
        var offered = current.GetProperty("fields").EnumerateArray()
            .Single(f => f.GetProperty("id").GetString() == "domain")
            .GetProperty("options").EnumerateArray()
            .Select(o => o.GetProperty("value").GetString())
            .ToArray();

        // The 134 ruled domains plus «أخرى», which criterion #3 pays 0 for.
        Assert.Equal(135, offered.Length);
        Assert.Equal("other", offered[^1]);
        Assert.DoesNotContain("dom-122", offered);
        Assert.DoesNotContain("dom-032", offered);
        Assert.DoesNotContain("dom-076", offered);
        // …and every value a new applicant CAN pick is one the business ruled on.
        Assert.All(offered[..^1], value => Assert.StartsWith("dom-", value!));
    }

    [Theory]
    [InlineData("trainer", true)]
    [InlineData("consultant", false)]
    [InlineData("content-developer", false)]
    [InlineData("question-writer", false)]
    public async Task preferredDeliveryMode_is_required_by_exactly_the_services_that_see_it(
        string service, bool expected)
    {
        /*
         * Business decision 2026-09-29: the field is Trainer-only. It used to
         * declare `requiredFor` = all four while `visibleFor` = trainer, which
         * both validators rendered harmless (a hidden field is skipped) but
         * which no reader could take at face value. The two lists now agree, so
         * «required» and «visible» answer the same question for every service.
         */
        var schema = await (await _client.GetAsync("/api/v1/applications/schema"))
            .Content.ReadFromJsonAsync<JsonElement>();
        var field = schema.GetProperty("fields").EnumerateArray()
            .Single(f => f.GetProperty("id").GetString() == "preferredDeliveryMode");

        var requiredFor = field.GetProperty("requiredFor").EnumerateArray()
            .Select(s => s.GetString()!).ToArray();
        var visibleFor = field.GetProperty("visibleFor").EnumerateArray()
            .Select(s => s.GetString()!).ToArray();

        Assert.Equal(expected, requiredFor.Contains(service));
        Assert.Equal(expected, visibleFor.Contains(service));
        // The declarations agree — that IS the correction, not a side effect.
        Assert.Equal(visibleFor, requiredFor);
        // The meaning and the options are untouched.
        Assert.Equal(
            ["online", "onsite", "blended"],
            field.GetProperty("options").EnumerateArray()
                .Select(o => o.GetProperty("value").GetString()!).ToArray());
    }

    [Fact]
    public async Task The_superseded_version_keeps_the_declaration_it_published_with()
    {
        // `dm-gap-01.2026-09-28` said all four services, and it still does: a
        // published version is history. The correction ships as 2026-09-29.
        var historical = await (await _client.GetAsync(
                "/api/v1/applications/schema?version=dm-gap-01.2026-09-28"))
            .Content.ReadFromJsonAsync<JsonElement>();
        var requiredFor = historical.GetProperty("fields").EnumerateArray()
            .Single(f => f.GetProperty("id").GetString() == "preferredDeliveryMode")
            .GetProperty("requiredFor").EnumerateArray()
            .Select(s => s.GetString()!).ToArray();

        Assert.Equal(
            ["trainer", "consultant", "content-developer", "question-writer"],
            requiredFor);
    }


    [Fact]
    public async Task The_owner_schema_is_served_publicly_and_verbatim()
    {
        // Anonymous on purpose — J-01 §3B lets a guest read the form first.
        var response = await _client.GetAsync("/api/v1/applications/schema");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var schema = await response.Content.ReadFromJsonAsync<JsonElement>();

        Assert.Equal("dm-gap-01.2026-11-10", schema.GetProperty("version").GetString());
        Assert.Equal(6, schema.GetProperty("sections").GetArrayLength());
        // 60: «القطاع» and «المجال (أخرى)» joined on 2026-10-07 (`P-342`),
        // «التخصص (أخرى)» and «اسم الشهادة (أخرى)» on 2026-10-19 (UAT), and
        // «البرامج أو الفعاليات (أخرى)» on 2026-10-28 (BUG-004). 62:
        // «التخصص العام (أخرى)» and «اسم الجامعة (أخرى)» on 2026-11-10 (BUG-060/062).
        Assert.Equal(62, schema.GetProperty("fields").GetArrayLength());
        Assert.Equal(5, schema.GetProperty("attachments").GetArrayLength());
        // Speaker is never self-service selectable (BR-0113).
        var selectable = schema.GetProperty("selectableServices").EnumerateArray()
            .Select(s => s.GetString()).ToArray();
        Assert.Equal(4, selectable.Length);
        Assert.DoesNotContain("speaker", selectable);

        // The stored definitions round-tripped whole: the domain
        // list, the URL patterns, and the SSO-owned read-only fields all
        // survive verbatim.
        var fields = schema.GetProperty("fields").EnumerateArray().ToArray();
        var domain = fields.Single(f => f.GetProperty("id").GetString() == "domain");
        // 134, not 147: the business classified 13 of the master list as
        // master-data problems on 2026-09-28, and a NEW application is no
        // longer offered them. Plus «أخرى» (2026-10-07, `P-342`).
        Assert.Equal(135, domain.GetProperty("options").GetArrayLength());
        Assert.Contains(fields, f =>
            f.TryGetProperty("validation", out var v) && v.TryGetProperty("pattern", out _));
        Assert.Contains(fields, f =>
            f.GetProperty("ownership").GetString() == "sso-profile");
    }

    [Fact]
    public async Task A_superseded_schema_version_is_still_served_by_name_and_unchanged()
    {
        var initial = await GetJsonAsync("/api/v1/applications/schema?version=dm-gap-01.2026-08-30");
        Assert.Equal("dm-gap-01.2026-08-30", initial.GetProperty("version").GetString());
        Assert.Equal(39, initial.GetProperty("fields").GetArrayLength());
        Assert.Equal(4, initial.GetProperty("attachments").GetArrayLength());
        var delivery = initial.GetProperty("fields").EnumerateArray()
            .Single(f => f.GetProperty("id").GetString() == "preferredDeliveryMode");
        Assert.Contains(delivery.GetProperty("options").EnumerateArray(),
            o => o.GetProperty("value").GetString() == "hybrid");

        var matrix = await GetJsonAsync("/api/v1/applications/schema?version=dm-gap-01.2026-09-14");
        Assert.Equal(47, matrix.GetProperty("fields").GetArrayLength());
        var specialization = matrix.GetProperty("fields").EnumerateArray()
            .Single(f => f.GetProperty("id").GetString() == "generalSpecialization");
        Assert.Equal("select", specialization.GetProperty("type").GetString());

        var unknown = await _client.GetAsync("/api/v1/applications/schema?version=no-such-version");
        Assert.Equal(HttpStatusCode.NotFound, unknown.StatusCode);
    }

    [Fact]
    public async Task The_decision_fields_of_2026_09_16_follow_their_rules_on_the_server()
    {
        var schema = await GetJsonAsync("/api/v1/applications/schema");
        var definitions = schema.GetProperty("fields").EnumerateArray()
            .Select(f => ApplicationFormLogic.Parse(f.GetRawText()))
            .ToDictionary(f => f.Id);
        string[] services = ["trainer"];
        static Dictionary<string, JsonElement> With(string json) =>
            JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(json)!;
        IReadOnlyList<FieldDefinition> all = [.. definitions.Values];

        // General specialization was free text until 2026-11-10, a list since
        // (BUG-060); the qualification label is «المؤهل».
        Assert.Equal("select", definitions["generalSpecialization"].Type);
        Assert.Contains(schema.GetProperty("fields").EnumerateArray(), f =>
            f.GetProperty("id").GetString() == "qualificationType"
            && f.GetProperty("labelAr").GetString() == "المؤهل");

        // Hours per day: a whole number from 1 to 24, optional.
        Assert.DoesNotContain("dailyTrainingHours",
            ApplicationFormLogic.MissingOrInvalidFields(all, services, With("{}")));
        foreach (var valid in new[] { "1", "8", "24" })
        {
            Assert.DoesNotContain("dailyTrainingHours", ApplicationFormLogic.MissingOrInvalidFields(
                all, services, With($"{{\"dailyTrainingHours\":\"{valid}\"}}")));
        }
        foreach (var invalid in new[] { "0", "25", "7.5", "-3", "ثمانية" })
        {
            Assert.Contains("dailyTrainingHours", ApplicationFormLogic.MissingOrInvalidFields(
                all, services, With($"{{\"dailyTrainingHours\":\"{invalid}\"}}")));
        }

        // The details open only for «نعم».
        var details = definitions["trainedBeforeDetails"];
        Assert.False(ApplicationFormLogic.IsVisible(details, services, With("{}")));
        Assert.False(ApplicationFormLogic.IsVisible(details, services, With("{\"hasTrainedBefore\":\"no\"}")));
        Assert.True(ApplicationFormLogic.IsVisible(details, services, With("{\"hasTrainedBefore\":\"yes\"}")));

        // Weekday availability accepts the seven days only.
        Assert.Contains("weekdayAvailability", ApplicationFormLogic.MissingOrInvalidFields(
            all, services, With("{\"weekdayAvailability\":[\"someday\"]}")));
        Assert.DoesNotContain("weekdayAvailability", ApplicationFormLogic.MissingOrInvalidFields(
            all, services, With("{\"weekdayAvailability\":[\"sunday\",\"thursday\"]}")));
    }

    [Fact]
    public async Task A_draft_resumed_on_an_older_version_is_carried_to_the_current_one()
    {
        await SignInApplicantAsync();
        var started = await PostJsonAsync("/api/v1/me/applications/draft/start", null);
        var draftId = Guid.Parse(started.GetProperty("draft").GetProperty("id").GetString()!);
        Assert.Equal(FormSchemaVersions.Current,
            started.GetProperty("draft").GetProperty("schemaVersion").GetString());

        // A draft started before this version was published.
        await using (var db = _database.CreateContext())
        {
            var draft = await db.Applications.SingleAsync(a => a.ApplicationId == draftId);
            draft.SchemaVersion = FormSchemaVersions.Initial;
            await db.SaveChangesAsync();
        }

        // Answered on the old form — `hybrid` is an option only that form offers.
        var saved = await PostJsonAsync("/api/v1/me/applications/draft", new
        {
            services = new[] { "trainer" },
            values = new Dictionary<string, object>
            {
                ["firstNameAr"] = "خالد",
                ["preferredDeliveryMode"] = "hybrid",
            },
        });
        Assert.Equal("hybrid", saved.GetProperty("values").GetProperty("preferredDeliveryMode").GetString());

        // P-381 (UAT BUG-006/007/014/015 re-test): resuming carries the draft to
        // the published form, so its applicant sees what the fix published. Its
        // answers are kept by field code and re-judged by the new form.
        var resumed = await PostJsonAsync("/api/v1/me/applications/draft/start", null);
        Assert.True(resumed.GetProperty("resumed").GetBoolean());
        Assert.Equal(FormSchemaVersions.Current,
            resumed.GetProperty("draft").GetProperty("schemaVersion").GetString());
        Assert.Equal("خالد",
            resumed.GetProperty("draft").GetProperty("values").GetProperty("firstNameAr").GetString());
        await using (var db = _database.CreateContext())
        {
            Assert.Equal(FormSchemaVersions.Current,
                (await db.Applications.SingleAsync(a => a.ApplicationId == draftId)).SchemaVersion);
        }

        // The current form's own fields now save on it.
        var newerField = await _client.PostAsJsonAsync("/api/v1/me/applications/draft", new
        {
            services = new[] { "trainer" },
            values = new Dictionary<string, object> { ["trainingLanguages"] = "ar" },
        });
        Assert.Equal(HttpStatusCode.OK, newerField.StatusCode);
    }

    [Fact]
    public async Task A_draft_carried_forward_drops_the_answers_its_new_form_cannot_hold()
    {
        await SignInApplicantAsync();
        var started = await PostJsonAsync("/api/v1/me/applications/draft/start", null);
        var draftId = Guid.Parse(started.GetProperty("draft").GetProperty("id").GetString()!);
        await using (var db = _database.CreateContext())
        {
            var draft = await db.Applications.SingleAsync(a => a.ApplicationId == draftId);
            draft.SchemaVersion = FormSchemaVersions.Initial;
            db.ApplicationFieldValues.Add(new ApplicationFieldValue
            {
                ValueId = Guid.NewGuid(),
                ApplicationId = draftId,
                FieldCode = "a-field-no-current-form-has",
                Value = "\"x\"",
            });
            await db.SaveChangesAsync();
        }

        await PostJsonAsync("/api/v1/me/applications/draft/start", null);

        await using var check = _database.CreateContext();
        Assert.DoesNotContain(
            await check.ApplicationFieldValues
                .Where(v => v.ApplicationId == draftId)
                .Select(v => v.FieldCode)
                .ToListAsync(),
            code => code == "a-field-no-current-form-has");
    }

    [Fact]
    public async Task A_carried_draft_keeps_a_single_preferred_period_as_a_list_and_drops_the_weekend()
    {
        // BUG-069 — «الفترات المفضلة» became a multi-select without «نهاية
        // الأسبوع». An answer given on the single-choice form survives as a
        // one-element list when it is still an option, and is dropped when not.
        foreach (var (stored, expected) in new[] { ("morning", (string?)"morning"), ("weekend", null) })
        {
            await SignInApplicantAsync();
            var started = await PostJsonAsync("/api/v1/me/applications/draft/start", null);
            var draftId = Guid.Parse(started.GetProperty("draft").GetProperty("id").GetString()!);
            await using (var db = _database.CreateContext())
            {
                var draft = await db.Applications.SingleAsync(a => a.ApplicationId == draftId);
                draft.SchemaVersion = FormSchemaVersions.UatRetest;
                db.ApplicationFieldValues.RemoveRange(
                    db.ApplicationFieldValues.Where(v => v.ApplicationId == draftId && v.FieldCode == "preferredPeriods"));
                db.ApplicationFieldValues.Add(new ApplicationFieldValue
                {
                    ValueId = Guid.NewGuid(),
                    ApplicationId = draftId,
                    FieldCode = "preferredPeriods",
                    Value = JsonSerializer.Serialize(stored),
                });
                await db.SaveChangesAsync();
            }

            var resumed = (await PostJsonAsync("/api/v1/me/applications/draft/start", null))
                .GetProperty("draft");

            Assert.Equal(FormSchemaVersions.Current, resumed.GetProperty("schemaVersion").GetString());
            var values = resumed.GetProperty("values");
            if (expected is null)
            {
                Assert.False(values.TryGetProperty("preferredPeriods", out _), stored);
            }
            else
            {
                Assert.Equal([expected], values.GetProperty("preferredPeriods").EnumerateArray()
                    .Select(v => v.GetString()));
            }
        }
    }

    [Fact]
    public async Task A_carried_draft_turns_a_typed_general_specialization_into_its_option_or_a_named_other()
    {
        // BUG-060 — «التخصص العام» was free text until dm-gap-01.2026-11-10.
        // Nothing typed is lost: an exact option name becomes that option,
        // anything else becomes «أخرى» with the text in «التخصص العام (أخرى)».
        await SignInApplicantAsync();
        var started = await PostJsonAsync("/api/v1/me/applications/draft/start", null);
        var draftId = Guid.Parse(started.GetProperty("draft").GetProperty("id").GetString()!);
        await using (var db = _database.CreateContext())
        {
            var draft = await db.Applications.SingleAsync(a => a.ApplicationId == draftId);
            draft.SchemaVersion = FormSchemaVersions.UatRetest;
            await db.SaveChangesAsync();
        }
        // Typed on the free-text form, one qualification each.
        await PostJsonAsync("/api/v1/me/applications/draft", new
        {
            services = new[] { "trainer" },
            values = new Dictionary<string, object>(),
            entries = new Dictionary<string, object>
            {
                ["education"] = new object[]
                {
                    new { entryId = "edu-1", values = new Dictionary<string, object> { ["generalSpecialization"] = " المحاسبة " } },
                    new { entryId = "edu-2", values = new Dictionary<string, object> { ["generalSpecialization"] = "Economics" } },
                    new { entryId = "edu-3", values = new Dictionary<string, object> { ["generalSpecialization"] = "الهندسة المالية" } },
                },
            },
        });

        var resumed = (await PostJsonAsync("/api/v1/me/applications/draft/start", null)).GetProperty("draft");

        Assert.Equal(FormSchemaVersions.Current, resumed.GetProperty("schemaVersion").GetString());
        var education = resumed.GetProperty("entries").GetProperty("education").EnumerateArray()
            .ToDictionary(e => e.GetProperty("entryId").GetString()!, e => e.GetProperty("values"));
        // The Arabic name and the English name of an option…
        Assert.Equal("spec-002", education["edu-1"].GetProperty("generalSpecialization").GetString());
        Assert.Equal("spec-008", education["edu-2"].GetProperty("generalSpecialization").GetString());
        Assert.False(education["edu-1"].TryGetProperty("generalSpecializationOther", out _));
        // …and anything else, kept word for word under «أخرى».
        Assert.Equal("spec-024", education["edu-3"].GetProperty("generalSpecialization").GetString());
        Assert.Equal("الهندسة المالية",
            education["edu-3"].GetProperty("generalSpecializationOther").GetString());
    }

    [Fact]
    public async Task A_typed_answer_reads_as_the_option_it_names_or_as_a_named_other()
    {
        var schema = await GetJsonAsync("/api/v1/applications/schema");
        var fields = schema.GetProperty("fields").EnumerateArray()
            .Select(f => ApplicationFormLogic.Parse(f.GetRawText()))
            .ToList();
        var general = fields.Single(f => f.Id == "generalSpecialization");
        Assert.Equal("select", general.Type);
        Assert.Equal(
            fields.Single(f => f.Id == "specializationDetail").Options!.Select(o => o.Value),
            general.Options!.Select(o => o.Value));
        IReadOnlyDictionary<string, JsonElement>? Conform(string text) =>
            ApplicationFormLogic.ConformTextToSelect(general, fields, JsonSerializer.SerializeToElement(text));

        Assert.Equal("spec-002", Conform("المحاسبة")!["generalSpecialization"].GetString());
        var other = Conform("الهندسة المالية")!;
        Assert.Equal("spec-024", other["generalSpecialization"].GetString());
        Assert.Equal("الهندسة المالية", other["generalSpecializationOther"].GetString());
        // Already an option, or nothing typed: left alone.
        Assert.Null(Conform("spec-002"));
        Assert.Null(Conform("  "));
    }

    [Fact]
    public async Task All_the_preferred_periods_is_the_whole_answer_never_one_of_several()
    {
        var schema = await GetJsonAsync("/api/v1/applications/schema");
        var periods = schema.GetProperty("fields").EnumerateArray()
            .Select(f => ApplicationFormLogic.Parse(f.GetRawText()))
            .Single(f => f.Id == "preferredPeriods");
        Assert.Equal("multi-select", periods.Type);
        Assert.Equal(["morning", "noon", "evening", "all-periods"], periods.Options!.Select(o => o.Value));
        Assert.True(periods.Options!.Single(o => o.Value == "all-periods").Exclusive);
        static JsonElement List(params string[] codes) => JsonSerializer.SerializeToElement(codes);

        Assert.True(ApplicationFormLogic.IsShapeValid(periods, List("all-periods")));
        Assert.True(ApplicationFormLogic.IsShapeValid(periods, List("morning", "noon", "evening")));
        Assert.False(ApplicationFormLogic.IsShapeValid(periods, List("all-periods", "morning")));
        Assert.False(ApplicationFormLogic.IsShapeValid(periods, List("weekend")));

        // The conversion the carry-over and the profile read share.
        Assert.Equal("[\"noon\"]", ApplicationFormLogic.ConformToField(
            periods, JsonSerializer.SerializeToElement("noon"))!.Value.GetRawText());
        Assert.Null(ApplicationFormLogic.ConformToField(periods, JsonSerializer.SerializeToElement("weekend")));
    }

    [Fact]
    public async Task The_api_judges_the_kind_of_input_every_typed_field_holds()
    {
        // J-01/F1 AC-6, UAT BUG-014/BUG-015 — the API refuses what the form flags.
        var schema = await GetJsonAsync("/api/v1/applications/schema");
        var definitions = schema.GetProperty("fields").EnumerateArray()
            .Select(f => ApplicationFormLogic.Parse(f.GetRawText()))
            .ToList();
        string[] services = ["trainer"];
        bool Fails(string field, string value) =>
            ApplicationFormLogic.MissingOrInvalidFields(
                definitions, services,
                new Dictionary<string, JsonElement> { [field] = JsonSerializer.SerializeToElement(value) })
                .Contains(field);

        Assert.True(Fails("firstNameAr", "Khalid"));
        Assert.True(Fails("firstNameAr", "خالد1"));
        Assert.False(Fails("firstNameAr", "خالد"));
        Assert.True(Fails("lastNameEn", "العتيبي"));
        Assert.False(Fails("lastNameEn", "Al-Otaibi"));
        Assert.True(Fails("firstNameEn", new string('A', 51)));
        Assert.True(Fails("linkedin", "https://example.com/me"));
        Assert.False(Fails("linkedin", "https://www.linkedin.com/in/me"));
        Assert.True(Fails("personalWebsite", "https://x"));
        Assert.False(Fails("personalWebsite", "https://example.com"));
        Assert.True(Fails("jobTitle", "12345"));
        Assert.False(Fails("jobTitle", "مستشار مالي"));
        Assert.True(Fails("responsibilities", "---"));

        // A date obtained or started is never in the future.
        var future = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(2))
            .ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
        foreach (var date in new[] { "qualificationDate", "certificateDate", "experienceStartDate" })
        {
            Assert.True(Fails(date, future), date);
            Assert.False(Fails(date, "2020-01-01"), date);
        }
    }

    [Fact]
    public async Task The_specialization_list_offers_other_once_and_never_its_footnote()
    {
        // BUG-006 re-test — the workbook's footnote row was a selectable value.
        var schema = await GetJsonAsync("/api/v1/applications/schema");
        var options = schema.GetProperty("fields").EnumerateArray()
            .Single(f => f.GetProperty("id").GetString() == "specializationDetail")
            .GetProperty("options").EnumerateArray()
            .ToDictionary(o => o.GetProperty("value").GetString()!, o => o.GetProperty("labelAr").GetString()!);
        Assert.Equal(24, options.Count);
        Assert.DoesNotContain("spec-025", options.Keys);
        Assert.Equal("أخرى", options["spec-024"]);

        // …and the version that offered it still serves it, unchanged.
        var previous = await GetJsonAsync("/api/v1/applications/schema?version=dm-gap-01.2026-10-19");
        Assert.Contains(previous.GetProperty("fields").EnumerateArray()
            .Single(f => f.GetProperty("id").GetString() == "specializationDetail")
            .GetProperty("options").EnumerateArray(),
            o => o.GetProperty("value").GetString() == "spec-025");
    }

    [Fact]
    public async Task The_university_list_offers_no_footnote_and_its_other_must_be_named()
    {
        // BUG-062 — «**عند اختياراخرى تتيح للخبيرأوالمدرب كتابة التخصص» was a
        // selectable university.
        var schema = await GetJsonAsync("/api/v1/applications/schema");
        var definitions = schema.GetProperty("fields").EnumerateArray()
            .Select(f => ApplicationFormLogic.Parse(f.GetRawText()))
            .ToList();
        var universities = definitions.Single(f => f.Id == "universityName").Options!;
        Assert.Equal(516, universities.Count);
        Assert.DoesNotContain(universities, o => o.Value == "uni-517" || o.LabelAr!.Contains('*'));
        Assert.Equal("أخرى", universities.Single(o => o.Value == "uni-516").LabelAr);

        var other = definitions.Single(f => f.Id == "universityNameOther");
        Assert.True(ApplicationFormLogic.IsOtherNaming(other, definitions));
        static Dictionary<string, JsonElement> With(string json) =>
            JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(json)!;
        string[] services = ["trainer"];
        Assert.True(ApplicationFormLogic.IsVisible(other, services, With("""{"universityName":"uni-516"}""")));
        Assert.False(ApplicationFormLogic.IsVisible(other, services, With("""{"universityName":"uni-001"}""")));
        Assert.True(ApplicationFormLogic.IsRequired(other, services, With("""{"universityName":"uni-516"}""")));

        // The version that offered the footnote still serves it, unchanged.
        var previous = await GetJsonAsync("/api/v1/applications/schema?version=dm-gap-01.2026-10-28");
        Assert.Contains(previous.GetProperty("fields").EnumerateArray()
            .Single(f => f.GetProperty("id").GetString() == "universityName")
            .GetProperty("options").EnumerateArray(),
            o => o.GetProperty("value").GetString() == "uni-517");
    }

    [Fact]
    public void A_select_answered_other_reads_as_what_the_applicant_wrote()
    {
        static FieldDefinition Field(string json) => ApplicationFormLogic.Parse(json);
        var select = Field("""{"id":"specializationDetail","type":"select","sectionId":"education","requiredFor":[],"options":[{"value":"spec-001"},{"value":"spec-024"}]}""");
        var naming = Field("""{"id":"specializationOther","type":"text","sectionId":"education","requiredFor":[],"dependsOn":{"fieldId":"specializationDetail","equals":"spec-024"}}""");
        var unrelated = Field("""{"id":"jobTitle","type":"text","sectionId":"experience","requiredFor":[]}""");
        FieldDefinition[] fields = [select, naming, unrelated];
        static Dictionary<string, JsonElement> With(string json) =>
            JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(json)!;

        Assert.True(ApplicationFormLogic.IsOtherNaming(naming, fields));
        Assert.False(ApplicationFormLogic.IsOtherNaming(unrelated, fields));
        Assert.Equal("الهندسة المالية", ApplicationFormLogic.OtherAnswerText(select, fields,
            With("""{"specializationDetail":"spec-024","specializationOther":" الهندسة المالية "}""")));
        Assert.Null(ApplicationFormLogic.OtherAnswerText(select, fields,
            With("""{"specializationDetail":"spec-001","specializationOther":"stale"}""")));
    }

    [Fact]
    public async Task End_date_shows_only_while_the_applicant_does_not_currently_work_there()
    {
        var schema = await GetJsonAsync("/api/v1/applications/schema");
        var definitions = schema.GetProperty("fields").EnumerateArray()
            .Select(f => ApplicationFormLogic.Parse(f.GetRawText()))
            .ToList();
        var endDate = definitions.Single(f => f.Id == "experienceEndDate");
        string[] services = ["trainer"];
        static Dictionary<string, JsonElement> With(string json) =>
            JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(json)!;

        // Never touched or switched off → shown; switched on → hidden.
        Assert.True(ApplicationFormLogic.IsVisible(endDate, services, With("{}")));
        Assert.True(ApplicationFormLogic.IsVisible(endDate, services, With("{\"currentlyEmployed\":false}")));
        Assert.False(ApplicationFormLogic.IsVisible(endDate, services, With("{\"currentlyEmployed\":true}")));

        // RUN-019 — while shown it is MANDATORY; while working there it is not.
        Assert.Contains("experienceEndDate",
            ApplicationFormLogic.MissingOrInvalidFields(definitions, services, With("{}")));
        Assert.DoesNotContain("experienceEndDate", ApplicationFormLogic.MissingOrInvalidFields(
            definitions, services, With("{\"currentlyEmployed\":true}")));
        // «عدد سنوات الخبرة» follows the same switch (ruling 2026-10-20): mandatory
        // while «أعمل حاليًا» is off, optional — but still shown — while it is on.
        var years = definitions.Single(f => f.Id == "yearsOfExperience");
        Assert.True(ApplicationFormLogic.IsVisible(years, services, With("{\"currentlyEmployed\":true}")));
        Assert.Contains("yearsOfExperience",
            ApplicationFormLogic.MissingOrInvalidFields(definitions, services, With("{}")));
        Assert.Contains("yearsOfExperience", ApplicationFormLogic.MissingOrInvalidFields(
            definitions, services, With("{\"currentlyEmployed\":false}")));
        Assert.DoesNotContain("yearsOfExperience", ApplicationFormLogic.MissingOrInvalidFields(
            definitions, services, With("{\"currentlyEmployed\":true}")));

        // BUG-014/BUG-015 — never before the start, and a date is a date.
        Assert.Contains("experienceEndDate", ApplicationFormLogic.MissingOrInvalidFields(
            definitions, services,
            With("{\"experienceStartDate\":\"2020-05-01\",\"experienceEndDate\":\"2019-12-31\"}")));
        Assert.DoesNotContain("experienceEndDate", ApplicationFormLogic.MissingOrInvalidFields(
            definitions, services,
            With("{\"experienceStartDate\":\"2020-05-01\",\"experienceEndDate\":\"2020-05-01\"}")));
        Assert.Contains("experienceStartDate", ApplicationFormLogic.MissingOrInvalidFields(
            definitions, services, With("{\"experienceStartDate\":\"01/05/2020\"}")));
        Assert.Contains("dateOfBirth", ApplicationFormLogic.MissingOrInvalidFields(
            definitions, services, With("{\"dateOfBirth\":\"2999-01-01\"}")));
    }

    [Fact]
    public async Task Choosing_other_opens_a_mandatory_name_for_specialization_and_certificate()
    {
        // BUG-006 / BUG-007 — «أخرى» is named, not stored as a bare code.
        var schema = await GetJsonAsync("/api/v1/applications/schema");
        var definitions = schema.GetProperty("fields").EnumerateArray()
            .Select(f => ApplicationFormLogic.Parse(f.GetRawText()))
            .ToList();
        string[] services = ["consultant"];
        static Dictionary<string, JsonElement> With(string json) =>
            JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(json)!;

        Assert.Contains(definitions.Single(f => f.Id == "certificateName").Options!,
            o => o.Value == "other");
        foreach (var (choice, named) in new[]
        {
            ("{\"specializationDetail\":\"spec-024\"}", "specializationOther"),
            ("{\"certificateName\":\"other\"}", "certificateNameOther"),
        })
        {
            Assert.Contains(named, ApplicationFormLogic.MissingOrInvalidFields(definitions, services, With(choice)));
            Assert.DoesNotContain(named, ApplicationFormLogic.MissingOrInvalidFields(definitions, services, With("{}")));
        }
    }

    /* ── the upload — `BR-0106`, and where the bytes actually go ─────────── */

    [Fact]
    public async Task An_uploaded_file_is_stored_and_can_be_read_back()
    {
        await SignInApplicantAsync();
        await PostJsonAsync("/api/v1/me/applications/draft/start", null);

        // ⚠️ The rule id the browser sends is the one the SCHEMA served, which
        // is the rule CODE. A test that passes the internal GUID proves the
        // endpoint works for a caller that does not exist.
        var schema = await GetJsonAsync("/api/v1/applications/schema");
        var ruleCode = schema.GetProperty("attachments").EnumerateArray()
            .First(r => r.GetProperty("acceptedFormats").EnumerateArray()
                .Any(f => f.GetString() == "pdf"))
            .GetProperty("id").GetString()!;

        var bytes = "%PDF-1.4 a real enough file"u8.ToArray();
        var uploaded = await UploadAsync(ruleCode, "cv.pdf", "application/pdf", bytes);
        Assert.Equal(HttpStatusCode.OK, uploaded.StatusCode);
        var wire = JsonSerializer.Deserialize<JsonElement>(
            await uploaded.Content.ReadAsStringAsync());
        var attachmentId = wire.GetProperty("id").GetString()!;
        Assert.Equal("cv.pdf", wire.GetProperty("fileName").GetString());
        Assert.Equal(bytes.Length, wire.GetProperty("sizeBytes").GetInt64());

        // The bytes are somewhere, and the somewhere is recorded on the row.
        await using (var db = _database.CreateContext())
        {
            var attachment = await db.Attachments.SingleAsync(
                a => a.AttachmentId == Guid.Parse(attachmentId));
            Assert.StartsWith("db:", attachment.StorageRef, StringComparison.Ordinal);
            Assert.NotNull(attachment.Checksum);
            // ⚠️ `G27` — no scanner is configured, and the row says exactly that
            // rather than claiming the file passed a check nobody ran.
            Assert.Equal(AttachmentScanStatuses.NotScanned, attachment.ScanStatus);
            Assert.True(await db.ApplicationAttachments.AnyAsync(
                a => a.AttachmentId == attachment.AttachmentId && a.RuleCode == ruleCode));
        }

        // And it comes back — an uploaded CV nobody can open is not an upload.
        var download = await _client.GetAsync($"/api/v1/attachments/{attachmentId}");
        Assert.Equal(HttpStatusCode.OK, download.StatusCode);
        Assert.Equal(bytes, await download.Content.ReadAsByteArrayAsync());
    }

    [Fact]
    public async Task The_rule_is_enforced_on_the_server_not_trusted_from_the_browser()
    {
        await SignInApplicantAsync();
        await PostJsonAsync("/api/v1/me/applications/draft/start", null);

        var schema = await GetJsonAsync("/api/v1/applications/schema");
        var ruleCode = schema.GetProperty("attachments").EnumerateArray()
            .First(r => r.GetProperty("acceptedFormats").EnumerateArray()
                .Any(f => f.GetString() == "pdf"))
            .GetProperty("id").GetString()!;

        // A client that ignored the input's `accept` attribute gets the same
        // answer as one that honoured it.
        var wrongFormat = await UploadAsync(ruleCode, "notes.exe", "application/octet-stream", [1, 2, 3]);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, wrongFormat.StatusCode);
        Assert.Contains("not an accepted format",
            await wrongFormat.Content.ReadAsStringAsync(), StringComparison.Ordinal);

        // Nothing was stored for a refused upload.
        await using (var db = _database.CreateContext())
        {
            Assert.False(await db.Attachments.AnyAsync(a => a.FileName == "notes.exe"));
        }
    }

    [Fact]
    public async Task A_removed_file_is_gone_and_its_slot_takes_another()
    {
        // RUN-020 / BUG-013 — the upload answered with the ATTACHMENT id, the
        // removal looked for the APPLICATION_ATTACHMENT id, and every removal
        // in the same visit 404'd silently: the CV came back on refresh, was
        // submitted, and a replacement hit «accepts 1 file(s)».
        await SignInApplicantAsync();
        await PostJsonAsync("/api/v1/me/applications/draft/start", null);

        var first = await UploadAsync("cv", "cv-old.pdf", "application/pdf", "%PDF-1.4 old"u8.ToArray());
        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        var firstId = (await first.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetString();

        Assert.Equal(HttpStatusCode.OK, (await _client.PostAsJsonAsync(
            "/api/v1/me/applications/draft/attachments/remove", new { attachmentId = firstId })).StatusCode);

        var second = await UploadAsync("cv", "cv-new.pdf", "application/pdf", "%PDF-1.4 new"u8.ToArray());
        Assert.Equal(HttpStatusCode.OK, second.StatusCode);
        var resumed = await PostJsonAsync("/api/v1/me/applications/draft/start", null);
        var files = resumed.GetProperty("draft").GetProperty("attachments").EnumerateArray()
            .Select(a => a.GetProperty("fileName").GetString()!).ToArray();
        Assert.Equal(["cv-new.pdf"], files);

        // …and the id the draft read hands out removes too.
        var resumedId = resumed.GetProperty("draft").GetProperty("attachments")[0].GetProperty("id").GetString();
        Assert.Equal(HttpStatusCode.OK, (await _client.PostAsJsonAsync(
            "/api/v1/me/applications/draft/attachments/remove", new { attachmentId = resumedId })).StatusCode);
        var emptied = await PostJsonAsync("/api/v1/me/applications/draft/start", null);
        Assert.Equal(0, emptied.GetProperty("draft").GetProperty("attachments").GetArrayLength());
    }

    [Fact]
    public async Task A_file_whose_content_is_not_its_extension_is_refused()
    {
        await SignInApplicantAsync();
        await PostJsonAsync("/api/v1/me/applications/draft/start", null);

        // A renamed executable: right name, wrong bytes.
        var renamed = await UploadAsync("cv", "cv.pdf", "application/pdf", "MZ\u0090\u0000"u8.ToArray());
        Assert.Equal(HttpStatusCode.UnprocessableEntity, renamed.StatusCode);
        Assert.Contains("\"reason\":\"format\"", await renamed.Content.ReadAsStringAsync(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task A_stored_pdf_on_the_server_disk_opens_for_preview()
    {
        /*
         * BUG-001 — the server runs the DISK store (`Documents__RootPath` in
         * deploy/docker-compose.yml), which keeps bytes only and answered
         * `application/octet-stream`; the download also always said
         * `attachment`. So no CV, screening document or agreement file could
         * be previewed in production. The type now comes from the ATTACHMENT
         * row's validated extension — never from the uploader, so a «.pdf»
         * declared `text/html` cannot render as a page.
         */
        var root = Path.Combine(Path.GetTempPath(), "eh-docs-" + Guid.NewGuid().ToString("N"));
        try
        {
            using var onDisk = TestOidc.Configure(
                _factory, _tokenEndpoint,
                ("ConnectionStrings:ExpertHub", _database.ConnectionString),
                ("Documents:RootPath", root));
            using var client = TestOidc.CreateClient(onDisk);
            await TestOidc.SignInAsync(client, _tokenEndpoint, "unmapped");
            Assert.Equal(HttpStatusCode.OK,
                (await client.PostAsync("/api/v1/me/applications/draft/start", null)).StatusCode);

            var bytes = "%PDF-1.4 on the server disk"u8.ToArray();
            using var form = new MultipartFormDataContent();
            form.Add(new StringContent("cv"), "ruleId");
            var file = new ByteArrayContent(bytes);
            file.Headers.ContentType = new System.Net.Http.Headers.MediaTypeHeaderValue("text/html");
            form.Add(file, "file", "السيرة الذاتية.pdf");
            var uploaded = await client.PostAsync("/api/v1/me/applications/draft/attachments", form);
            Assert.Equal(HttpStatusCode.OK, uploaded.StatusCode);
            var id = (await uploaded.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetString();

            await using (var db = _database.CreateContext())
            {
                Assert.StartsWith("file:", (await db.Attachments.SingleAsync(
                    a => a.AttachmentId == Guid.Parse(id!))).StorageRef, StringComparison.Ordinal);
            }
            var download = await client.GetAsync($"/api/v1/attachments/{id}");
            Assert.Equal(HttpStatusCode.OK, download.StatusCode);
            Assert.Equal("application/pdf", download.Content.Headers.ContentType?.MediaType);
            Assert.Equal("inline", download.Content.Headers.ContentDisposition?.DispositionType);
            Assert.Equal("السيرة الذاتية.pdf", download.Content.Headers.ContentDisposition?.FileNameStar);
            Assert.Equal("nosniff", download.Headers.GetValues("X-Content-Type-Options").Single());
            Assert.Equal(bytes, await download.Content.ReadAsByteArrayAsync());
        }
        finally
        {
            if (Directory.Exists(root))
            {
                Directory.Delete(root, recursive: true);
            }
        }
    }

    private async Task<HttpResponseMessage> UploadAsync(
        string ruleId, string fileName, string mimeType, byte[] content)
    {
        using var form = new MultipartFormDataContent();
        form.Add(new StringContent(ruleId), "ruleId");
        var file = new ByteArrayContent(content);
        file.Headers.ContentType = new System.Net.Http.Headers.MediaTypeHeaderValue(mimeType);
        form.Add(file, "file", fileName);
        return await _client.PostAsync("/api/v1/me/applications/draft/attachments", form);
    }

    /* ── the draft — BR-0107: no reference until submission ────────────────── */

    [Fact]
    public async Task A_draft_starts_saves_and_resumes_without_ever_holding_a_reference()
    {
        await SignInApplicantAsync();

        var started = await PostJsonAsync("/api/v1/me/applications/draft/start", null);
        Assert.False(started.GetProperty("resumed").GetBoolean());
        Assert.Equal(JsonValueKind.Null, started.GetProperty("blockReason").ValueKind);
        var draftId = started.GetProperty("draft").GetProperty("id").GetString()!;

        var saved = await PostJsonAsync("/api/v1/me/applications/draft", new
        {
            services = new[] { "trainer" },
            values = new Dictionary<string, object> { ["firstNameAr"] = "سارة" },
        });
        Assert.Equal("سارة", saved.GetProperty("values").GetProperty("firstNameAr").GetString());

        var resumed = await PostJsonAsync("/api/v1/me/applications/draft/start", null);
        Assert.True(resumed.GetProperty("resumed").GetBoolean());
        Assert.Equal(draftId, resumed.GetProperty("draft").GetProperty("id").GetString());

        // The list shows the draft with a NULL reference — BR-0107.
        var list = await GetJsonAsync("/api/v1/me/applications/?page=1&pageSize=10");
        var row = list.GetProperty("items").EnumerateArray().Single();
        Assert.Equal(JsonValueKind.Null, row.GetProperty("reference").ValueKind);
        Assert.False(list.GetProperty("canCreateNew").GetBoolean());
    }

    [Fact]
    public async Task An_accredited_trainer_is_routed_to_add_service_not_a_second_application()
    {
        var session = await SignInApplicantAsync();
        _ = session;
        await using (var db = _database.CreateContext())
        {
            var user = await db.Users.SingleAsync(u => u.ExternalIdentityId == TestOidc.Subject);
            var trainerRole = await db.Roles.SingleAsync(r => r.Code == RoleCode.Trainer);
            db.UserRoles.Add(new UserRole
            {
                UserRoleId = Guid.NewGuid(),
                UserId = user.UserId,
                RoleId = trainerRole.RoleId,
                AssignedBy = user.UserId,
                AssignedAt = DateTime.UtcNow,
            });
            await db.SaveChangesAsync();
        }

        // The role alone (FAST-granted, `P-234`) is not accreditation here:
        // add-service would auto-reject them (no agreement), so they apply.
        var started = await PostJsonAsync("/api/v1/me/applications/draft/start", null);
        Assert.Equal(JsonValueKind.Null, started.GetProperty("blockReason").ValueKind);
        Assert.NotEqual(JsonValueKind.Null, started.GetProperty("draft").ValueKind);

        Guid approvedId;
        await using (var db = _database.CreateContext())
        {
            var user = await db.Users.SingleAsync(u => u.ExternalIdentityId == TestOidc.Subject);            var approved = new Application
            {
                ApplicationId = Guid.NewGuid(),
                ApplicantUserId = user.UserId,
                SchemaVersion = FormSchemaVersions.Current,
                Reference = "EH-2026-00008",
                Status = ApplicationStatuses.Approved,
                Origin = ApplicationOrigins.SelfService,
                CreatedAt = DateTime.UtcNow,
                SubmittedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow,
            };
            db.Applications.Add(approved);
            await db.SaveChangesAsync();
            approvedId = approved.ApplicationId;
        }

        // The block names the accredited application, so the page's
        // «إضافة خدمة» button opens its add-service form directly.
        var routed = await PostJsonAsync("/api/v1/me/applications/draft/start", null);
        Assert.Equal("approved-trainer", routed.GetProperty("blockReason").GetString());
        Assert.Equal(
            approvedId.ToString(), routed.GetProperty("blockedByApplicationId").GetString());
    }

    /* ── submission — BR-0105, BR-0107, and the CAP-07 raise ───────────────── */

    [Fact]
    public async Task Submission_enforces_completeness_issues_the_reference_and_raises_EV_0101()
    {
        await SignInApplicantAsync();
        await PostJsonAsync("/api/v1/me/applications/draft/start", null);

        // Route EV-0101 so the raise has somewhere to land — BE-05 and BE-06
        // proving each other: submission → dispatcher → log + outbox.
        await SeedRoutedEventAsync("EV-0101");

        // Incomplete on purpose: the completeness gate answers, with codes.
        var incomplete = await _client.PostAsJsonAsync("/api/v1/me/applications/submit", new
        {
            services = new[] { "trainer" },
            values = new Dictionary<string, object> { ["firstNameAr"] = "سارة" },
        });
        Assert.Equal(HttpStatusCode.BadRequest, incomplete.StatusCode);
        var problem = await incomplete.Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(problem.GetProperty("fieldErrors").GetArrayLength() > 0);

        // Fill every required field FROM THE SERVED SCHEMA (no second list to
        // drift), seed the required attachments directly (G26 keeps uploads
        // closed), and submit.
        var values = await CompleteValuesForAsync("trainer");
        await SeedAllAttachmentsAsync();
        var submitted = await PostJsonAsync("/api/v1/me/applications/submit", new
        {
            services = new[] { "trainer" },
            values,
        });
        var reference = submitted.GetProperty("reference").GetString()!;
        Assert.Matches(@"^EH-\d{4}-00001$", reference);

        await using (var db = _database.CreateContext())
        {
            var application = await db.Applications.SingleAsync(a => a.Reference == reference);
            Assert.Equal("submitted", application.Status);
            Assert.NotNull(application.SubmittedAt);
            Assert.Equal("pending",
                (await db.ApplicationServices.SingleAsync(
                    s => s.ApplicationId == application.ApplicationId)).Outcome);

            // The submission confirmation went through CAP-07 in the same
            // transaction: in-platform row landed, the email queued on INT-04.
            var logged = await db.NotificationLog.SingleAsync(
                l => l.EventCode == "EV-0101" && l.Channel == "in-platform");
            Assert.Equal("success", logged.SendStatus);
            var queued = await db.OutboxMessages.SingleAsync(
                m => m.SystemCode == IntegrationSystems.EmailGateway);
            Assert.Contains(reference, queued.Payload, StringComparison.Ordinal);
        }

        // BR-0101 now blocks a second application, pointing at the open one.
        var again = await PostJsonAsync("/api/v1/me/applications/draft/start", null);
        Assert.Equal("open-application", again.GetProperty("blockReason").GetString());

        // And with the draft gone, submit has nothing to act on.
        var empty = await _client.PostAsJsonAsync("/api/v1/me/applications/submit", new
        {
            services = new[] { "trainer" },
            values = new Dictionary<string, object>(),
        });
        Assert.Equal(HttpStatusCode.Conflict, empty.StatusCode);
    }

    [Fact]
    public async Task A_submission_in_the_forms_own_shape_judges_repeatable_sections_per_entry()
    {
        // The regression: the form sends a repeatable section's answers in
        // `entries` ONLY, and the gate judged them against the flat values —
        // so every live submission failed "Application is incomplete.".
        await SignInApplicantAsync();
        await PostJsonAsync("/api/v1/me/applications/draft/start", null);
        await SeedRoutedEventAsync("EV-0101");

        var schema = await GetJsonAsync("/api/v1/applications/schema");
        var minEntries = schema.GetProperty("sections").EnumerateArray()
            .Where(s => s.TryGetProperty("repeatable", out _))
            .ToDictionary(
                s => s.GetProperty("id").GetString()!,
                s => s.GetProperty("repeatable").GetProperty("minEntries").GetInt32());
        var sectionOf = schema.GetProperty("fields").EnumerateArray().ToDictionary(
            f => f.GetProperty("id").GetString()!,
            f => f.GetProperty("sectionId").GetString()!);
        Assert.Contains(minEntries, s => s.Value == 0);
        Assert.Contains(minEntries, s => s.Value > 0);

        var all = await CompleteValuesForAsync("trainer");
        var flat = all
            .Where(v => !minEntries.ContainsKey(sectionOf[v.Key]))
            .ToDictionary(v => v.Key, v => v.Value);
        // A required section gets one complete entry; an optional one (the
        // certificates) gets none — and so owes no per-entry file.
        Dictionary<string, object[]> EntriesWith(Func<string, Dictionary<string, object?>> valuesOf) =>
            minEntries.ToDictionary(
                s => s.Key,
                s => s.Value == 0
                    ? Array.Empty<object>()
                    : new object[] { new { entryId = $"{s.Key}-1", values = valuesOf(s.Key) } });
        var optionalSections = minEntries.Where(s => s.Value == 0).Select(s => s.Key).ToHashSet();
        await SeedAllAttachmentsAsync(rule => rule.PerEntryOf is null
            || !optionalSections.Contains(rule.PerEntryOf));

        // An empty required entry fails, keyed by its entry.
        var blankEntries = await _client.PostAsJsonAsync("/api/v1/me/applications/submit", new
        {
            services = new[] { "trainer" },
            values = flat,
            entries = EntriesWith(_ => new Dictionary<string, object?>()),
        });
        Assert.Equal(HttpStatusCode.BadRequest, blankEntries.StatusCode);
        var problem = await blankEntries.Content.ReadFromJsonAsync<JsonElement>();
        var fieldErrors = problem.GetProperty("fieldErrors").EnumerateArray()
            .Select(e => e.GetString()!)
            .ToList();
        Assert.NotEmpty(fieldErrors);
        Assert.All(fieldErrors, key => Assert.Contains("::", key, StringComparison.Ordinal));
        Assert.Empty(problem.GetProperty("missingAttachmentRuleIds").EnumerateArray());

        // Filled in, it is accepted.
        var submitted = await PostJsonAsync("/api/v1/me/applications/submit", new
        {
            services = new[] { "trainer" },
            values = flat,
            entries = EntriesWith(section => all
                .Where(v => sectionOf[v.Key] == section)
                .ToDictionary(v => v.Key, v => v.Value)),
        });
        Assert.Matches(@"^EH-\d{4}-\d{5}$", submitted.GetProperty("reference").GetString()!);
    }

    [Fact]
    public async Task The_stage_gated_actions_conflict_for_everything_this_stage_can_produce()
    {
        await SignInApplicantAsync();
        var applicationId = await SeedSubmittedApplicationAsync();

        foreach (var action in new[] { "interview-slot", "interview-reschedule", "agreement-decision" })
        {
            var response = await _client.PostAsJsonAsync(
                $"/api/v1/me/applications/{applicationId}/{action}", new { });
            Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        }

        var foreign = await _client.PostAsJsonAsync(
            $"/api/v1/me/applications/{Guid.NewGuid()}/interview-slot", new { });
        Assert.Equal(HttpStatusCode.NotFound, foreign.StatusCode);

        // The detail itself serves the stage's truth: no interview, no
        // agreement, sync none, timeline current at "submitted".
        var detail = await GetJsonAsync($"/api/v1/me/applications/{applicationId}");
        Assert.Equal(JsonValueKind.Null, detail.GetProperty("interview").ValueKind);
        Assert.Equal("not-ready", detail.GetProperty("agreementState").GetString());
        Assert.Equal("none", detail.GetProperty("sync").GetString());
        var first = detail.GetProperty("timeline").EnumerateArray().First();
        Assert.Equal("current", first.GetProperty("state").GetString());
    }

    /* ── add-service — BR-0110/BR-0111/BR-0112, and J-03's decision ────────── */

    [Fact]
    public async Task Add_service_bypasses_screening_into_one_decision_with_the_addendum_required()
    {
        await SignInApplicantAsync();
        var applicationId = await SeedApprovedApplicationAsync("trainer");

        var context = await GetJsonAsync($"/api/v1/me/applications/{applicationId}/services/context");
        Assert.True(context.GetProperty("eligible").GetBoolean());
        Assert.True(context.GetProperty("fastAvailable").GetBoolean());
        Assert.Equal("trainer",
            context.GetProperty("currentServices").EnumerateArray().Single().GetString());

        // BR-0110 — the held service cannot be requested again.
        var duplicate = await _client.PostAsJsonAsync(
            $"/api/v1/me/applications/{applicationId}/services",
            new { service = "trainer", values = new Dictionary<string, object>() });
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);

        var created = await PostJsonAsync($"/api/v1/me/applications/{applicationId}/services", new
        {
            service = "consultant",
            values = new Dictionary<string, object> { ["consulting-areas"] = "إدارة المخاطر" },
            attachments = Array.Empty<object>(),
        });
        var requestId = created.GetProperty("requestId").GetString()!;

        // The internal half: queue → detail → decision.
        using var staff = TestOidc.CreateClient(_configured!);
        await TestOidc.SignInAsync(staff, _tokenEndpoint, "fa-staff");
        // F-0305 إلحاق خدمة جديدة — Staff's, in the default matrix (P-190).
        await GrantAsync(TestOidc.Subject, RoleCode.Staff);

        var queue = await (await staff.GetAsync("/api/v1/internal/service-requests/"))
            .Content.ReadFromJsonAsync<JsonElement>();
        var row = queue.GetProperty("items").EnumerateArray().Single();
        Assert.Matches(@"^EH-ASR-\d{4}-0001$", row.GetProperty("reference").GetString());
        Assert.Equal(1, queue.GetProperty("pendingCount").GetInt32());

        // F3/AC-4 — no addendum, no finalized approval.
        var bare = await staff.PostAsJsonAsync(
            $"/api/v1/internal/service-requests/{requestId}/decision",
            new { kind = "approve", note = "" });
        Assert.Equal(HttpStatusCode.BadRequest, bare.StatusCode);
        // …and a file NAME is not an addendum: the document itself is required.
        var nameOnly = await staff.PostAsJsonAsync(
            $"/api/v1/internal/service-requests/{requestId}/decision",
            new { kind = "approve", addendum = new { fileName = "addendum.pdf", sizeBytes = 1 }, note = "" });
        Assert.Equal(HttpStatusCode.BadRequest, nameOnly.StatusCode);

        var approved = await staff.PostAsJsonAsync(
            $"/api/v1/internal/service-requests/{requestId}/decision",
            new
            {
                kind = "approve",
                addendum = new { fileName = "addendum-consultant.pdf", sizeBytes = 120_000, attachmentId = (await TestDocuments.UploadInternalAsync(staff, "service-addendum", "addendum-consultant.pdf")).GetProperty("attachmentId").GetString() },
                note = "اكتمل الملحق",
            });
        Assert.Equal(HttpStatusCode.OK, approved.StatusCode);
        var detail = await approved.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("approved", detail.GetProperty("status").GetString());
        Assert.False(detail.GetProperty("viewer").GetProperty("canDecide").GetBoolean());

        // The trainer's approved scope widened — our own accreditation record.
        var after = await GetJsonAsync($"/api/v1/me/applications/{applicationId}/services/context");
        Assert.Equal(2, after.GetProperty("currentServices").GetArrayLength());

        // And a second decision finds it already decided.
        var again = await staff.PostAsJsonAsync(
            $"/api/v1/internal/service-requests/{requestId}/decision",
            new { kind = "reject", reasonId = "other", reasonText = "x" });
        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);
    }

    [Fact]
    public async Task A_service_request_is_tracked_by_its_trainer_and_reviewed_against_the_active_agreement()
    {
        // RUN-018 / BUG-019 / BUG-022 / BUG-025.
        await SignInApplicantAsync();
        var applicationId = await SeedApprovedApplicationAsync("trainer");
        await SeedRoutedEventAsync("EV-0103");
        string agreementReference;
        string fieldCode, optionValue, optionLabel;
        await using (var db = _database.CreateContext())
        {
            agreementReference = (await db.Agreements.SingleAsync(a => a.ApplicationId == applicationId)).Reference;
            // Any select field of the current form, answered with its first option.
            var select = (await db.FormFields
                    .Where(f => f.SchemaVersion == FormSchemaVersions.Current && f.InputType == "select")
                    .ToListAsync())
                .First(f => f.Definition.Contains("\"options\":[{", StringComparison.Ordinal));
            fieldCode = select.FieldCode;
            using var definition = JsonDocument.Parse(select.Definition);
            var option = definition.RootElement.GetProperty("options")[0];
            optionValue = option.GetProperty("value").GetString()!;
            optionLabel = option.GetProperty("labelAr").GetString()!;
        }

        var created = await PostJsonAsync($"/api/v1/me/applications/{applicationId}/services", new
        {
            service = "consultant",
            values = new Dictionary<string, object> { [fieldCode] = optionValue },
            attachments = Array.Empty<object>(),
        });
        var requestId = created.GetProperty("requestId").GetString()!;
        var reference = created.GetProperty("reference").GetString()!;
        Assert.Matches(@"^EH-ASR-\d{4}-\d{4}$", reference);

        // BUG-022 — a PENDING request is not an approved service.
        var pending = await _client.PostAsJsonAsync(
            $"/api/v1/me/applications/{applicationId}/services",
            new { service = "consultant", values = new Dictionary<string, object>() });
        Assert.Equal(HttpStatusCode.Conflict, pending.StatusCode);
        Assert.Equal("service-request-pending",
            (await pending.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("detail").GetString());
        var held = await _client.PostAsJsonAsync(
            $"/api/v1/me/applications/{applicationId}/services",
            new { service = "trainer", values = new Dictionary<string, object>() });
        Assert.Equal("service-already-approved",
            (await held.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("detail").GetString());

        // BUG-019 / BUG-021 — the trainer sees the request, its number and its status.
        var mine = await GetJsonAsync("/api/v1/me/service-requests");
        var listed = mine.GetProperty("items").EnumerateArray().Single();
        Assert.Equal(reference, listed.GetProperty("reference").GetString());
        Assert.Equal("pending", listed.GetProperty("status").GetString());
        Assert.Equal(applicationId.ToString(), mine.GetProperty("addServiceApplicationId").GetString());

        // RUN-018 — the reviewer sees the agreement in effect and a label, not a code.
        using var staff = TestOidc.CreateClient(_configured!);
        await TestOidc.SignInAsync(staff, _tokenEndpoint, "fa-staff");
        await GrantAsync(TestOidc.Subject, RoleCode.Staff);
        var detail = await (await staff.GetAsync($"/api/v1/internal/service-requests/{requestId}"))
            .Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(agreementReference,
            detail.GetProperty("trainerContext").GetProperty("agreement").GetProperty("reference").GetString());
        Assert.True(detail.GetProperty("viewer").GetProperty("canDecide").GetBoolean());
        Assert.Equal(optionLabel,
            detail.GetProperty("submittedFields").EnumerateArray().Single().GetProperty("value").GetString());

        // BUG-025 — the approval reaches the trainer in-platform.
        var approved = await staff.PostAsJsonAsync(
            $"/api/v1/internal/service-requests/{requestId}/decision",
            new
            {
                kind = "approve",
                addendum = new { fileName = "addendum.pdf", sizeBytes = 1, attachmentId = (await TestDocuments.UploadInternalAsync(staff, "service-addendum", "addendum.pdf")).GetProperty("attachmentId").GetString() },
                note = "",
            });
        Assert.Equal(HttpStatusCode.OK, approved.StatusCode);
        var inbox = await GetJsonAsync("/api/v1/me/notifications");
        Assert.Equal("EV-0103", inbox.EnumerateArray().Single().GetProperty("eventCode").GetString());
        var home = await GetJsonAsync("/api/v1/me/home");
        Assert.Equal($"إشعار: {reference}",
            home.GetProperty("notifications").EnumerateArray().Single().GetProperty("title").GetString());
    }

    [Fact]
    public async Task A_file_stored_with_a_service_request_downloads_under_the_requests_gate_only()
    {
        // P-395 — SRQ-Detail «تنزيل»: the reviewer opens what the trainer
        // submitted, through the request's own gate; nobody else's file rides
        // along, and a name-only entry has no link.
        await SignInApplicantAsync();
        var applicationId = await SeedApprovedApplicationAsync("trainer");
        using var staff = TestOidc.CreateClient(_configured!);
        await TestOidc.SignInAsync(staff, _tokenEndpoint, "fa-staff");
        await GrantAsync(TestOidc.Subject, RoleCode.Staff);

        var bytes = "%PDF-1.4 ttt certificate"u8.ToArray();
        var stored = Guid.Parse((await TestDocuments.UploadInternalAsync(
            staff, "service-addendum", "ttt-certificate.pdf", bytes)).GetProperty("attachmentId").GetString()!);
        var foreign = await TestDocuments.SeedAsync(_database);
        await using (var db = _database.CreateContext())
        {
            // The trainer's own stored file.
            var trainerUserId = (await db.Applications.SingleAsync(a => a.ApplicationId == applicationId))
                .ApplicantUserId;
            var attachment = await db.Attachments.SingleAsync(a => a.AttachmentId == stored);
            attachment.UploadedBy = trainerUserId;
            await db.SaveChangesAsync();
        }

        // Someone else's file is refused at submission.
        var smuggled = await _client.PostAsJsonAsync($"/api/v1/me/applications/{applicationId}/services", new
        {
            service = "consultant",
            values = new Dictionary<string, object>(),
            attachments = new[] { new { ruleId = "ttt-certificate", fileName = "x.pdf", sizeBytes = 1, attachmentId = foreign } },
        });
        Assert.Equal(HttpStatusCode.BadRequest, smuggled.StatusCode);

        var created = await PostJsonAsync($"/api/v1/me/applications/{applicationId}/services", new
        {
            service = "consultant",
            values = new Dictionary<string, object>(),
            attachments = new object[]
            {
                new { ruleId = "ttt-certificate", fileName = "ttt-certificate.pdf", sizeBytes = bytes.Length, attachmentId = stored.ToString() },
                new { ruleId = "cv", fileName = "cv.pdf", sizeBytes = 10 },
            },
        });
        var requestId = created.GetProperty("requestId").GetString()!;

        var detail = await (await staff.GetAsync($"/api/v1/internal/service-requests/{requestId}"))
            .Content.ReadFromJsonAsync<JsonElement>();
        var files = detail.GetProperty("submittedAttachments").EnumerateArray().ToList();
        var url = files.Single(f => f.GetProperty("fileName").GetString() == "ttt-certificate.pdf")
            .GetProperty("downloadUrl").GetString();
        Assert.Equal($"/v1/internal/service-requests/{requestId}/attachments/{stored:D}", url);
        Assert.Equal(JsonValueKind.Null,
            files.Single(f => f.GetProperty("fileName").GetString() == "cv.pdf")
                .GetProperty("downloadUrl").ValueKind);

        // Allowed: the reviewer downloads it, as a download.
        var download = await staff.GetAsync($"/api{url}");
        Assert.Equal(HttpStatusCode.OK, download.StatusCode);
        Assert.Equal(bytes, await download.Content.ReadAsByteArrayAsync());
        Assert.Equal("attachment", download.Content.Headers.ContentDisposition?.DispositionType);

        // Refused: the trainer is not on the internal surface…
        Assert.Equal(HttpStatusCode.Forbidden, (await _client.GetAsync($"/api{url}")).StatusCode);
        // …and a file the request does not carry is not served through it.
        Assert.Equal(HttpStatusCode.NotFound, (await staff.GetAsync(
            $"/api/v1/internal/service-requests/{requestId}/attachments/{foreign}")).StatusCode);
    }

    [Fact]
    public async Task Staff_nominate_an_existing_user_by_id_and_the_application_is_the_nominees()
    {
        // J-02 — owner ruling 2026-10-13: «build it back and the internal
        // staff should be able to link it with user id».
        await SignInApplicantAsync();
        using var staff = TestOidc.CreateClient(_configured!);
        await TestOidc.SignInAsync(staff, _tokenEndpoint, "fa-staff", subject: "nominator-1", displayName: "موظفة الترشيح");
        await GrantAsync("nominator-1", RoleCode.Staff);
        Guid nomineeId, staffId;
        await using (var db = _database.CreateContext())
        {
            nomineeId = (await db.Users.SingleAsync(u => u.ExternalIdentityId == TestOidc.Subject)).UserId;
            staffId = (await db.Users.SingleAsync(u => u.ExternalIdentityId == "nominator-1")).UserId;
        }

        // Linked by the user's id; the staff member never nominates themselves.
        var candidates = await (await staff.GetAsync($"/api/v1/internal/nominations/candidates?q={nomineeId}"))
            .Content.ReadFromJsonAsync<JsonElement>();
        var candidate = candidates.EnumerateArray().Single();
        Assert.Equal(JsonValueKind.Null, candidate.GetProperty("blocked").ValueKind);
        Assert.Equal(HttpStatusCode.Conflict,
            (await staff.PostAsync($"/api/v1/internal/nominations/{staffId}/draft/start", null)).StatusCode);
        // An applicant holds no F-0102.
        Assert.Equal(HttpStatusCode.Forbidden,
            (await _client.GetAsync($"/api/v1/internal/nominations/candidates?q={nomineeId}")).StatusCode);

        var started = await (await staff.PostAsync($"/api/v1/internal/nominations/{nomineeId}/draft/start", null))
            .Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(JsonValueKind.Object, started.GetProperty("draft").ValueKind);
        // The nominee cannot open a second application meanwhile (BR-0101).
        var own = await PostJsonAsync("/api/v1/me/applications/draft/start", null);
        Assert.Equal("open-application", own.GetProperty("blockReason").GetString());

        await SeedRoutedEventAsync("EV-0102");
        var values = await CompleteValuesForAsync("trainer");
        await SeedAllAttachmentsAsync();
        var submit = await staff.PostAsJsonAsync($"/api/v1/internal/nominations/{nomineeId}/submit", new
        {
            services = new[] { "trainer" },
            values,
        });
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);
        var reference = (await submit.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("reference").GetString();

        await using (var db = _database.CreateContext())
        {
            var application = await db.Applications.SingleAsync(a => a.Reference == reference);
            Assert.Equal(nomineeId, application.ApplicantUserId);
            Assert.Equal(ApplicationOrigins.InternalNomination, application.Origin);
            Assert.Equal(staffId, application.NominatedBy);
            Assert.Equal("submitted", application.Status);
            // The nominee is told with EV-0102, not the self-service EV-0101.
            var raised = await db.NotificationOccurrences
                .Where(o => o.SourceEntityId == application.ApplicationId)
                .Select(o => o.EventCode)
                .ToListAsync();
            Assert.Equal(["EV-0102"], raised);
        }
        // …and it is in the nominee's own list.
        var mine = await GetJsonAsync("/api/v1/me/applications?page=1&pageSize=10");
        Assert.Equal(reference, mine.GetProperty("items")[0].GetProperty("reference").GetString());
    }

    [Fact]
    public async Task With_no_active_agreement_a_service_request_is_rejected_automatically_and_cannot_be_approved()
    {
        // RB-03 (Notion, 2026-09-20): «automatically rejected with a dedicated
        // reason ("no active agreement") … cannot be overridden» (`P-345`).
        await SignInApplicantAsync();
        var applicationId = await SeedApprovedApplicationAsync("trainer", withActiveAgreement: false);

        // Submitted with none: rejected at once, and the trainer is told why.
        var created = await PostJsonAsync($"/api/v1/me/applications/{applicationId}/services", new
        {
            service = "consultant",
            values = new Dictionary<string, object> { ["consulting-areas"] = "إدارة المخاطر" },
            attachments = Array.Empty<object>(),
        });
        Assert.Equal("rejected", created.GetProperty("status").GetString());
        Assert.Equal("no-active-agreement", created.GetProperty("rejectionReason").GetString());

        using var staff = TestOidc.CreateClient(_configured!);
        await TestOidc.SignInAsync(staff, _tokenEndpoint, "fa-staff");
        await GrantAsync(TestOidc.Subject, RoleCode.Staff);
        var requestId = created.GetProperty("requestId").GetString()!;
        var detail = await (await staff.GetAsync($"/api/v1/internal/service-requests/{requestId}"))
            .Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("rejected", detail.GetProperty("status").GetString());
        Assert.Equal("no-active-agreement",
            detail.GetProperty("decision").GetProperty("reasonId").GetString());
        // Served with its label, but never offered to the decision-maker.
        Assert.True(detail.GetProperty("rejectionReasons").EnumerateArray()
            .Single(r => r.GetProperty("id").GetString() == "no-active-agreement")
            .GetProperty("system").GetBoolean());

        // A request still pending when the agreement is no longer active
        // (here: one made before this rule) is rejected the same way on review —
        // even when the decision-maker asks to approve.
        Guid pendingId;
        await using (var db = _database.CreateContext())
        {
            var trainerUserId = (await db.Applications.SingleAsync(a => a.ApplicationId == applicationId))
                .ApplicantUserId;
            var pending = new ServiceRequest
            {
                ServiceRequestId = Guid.NewGuid(),
                ApplicationId = applicationId,
                TrainerUserId = trainerUserId,
                Reference = "EH-ASR-2026-9901",
                RequestedService = "question-writer",
                Status = ServiceRequestStatuses.Pending,
                DeltaValues = "{}",
                DeltaAttachments = "[]",
                SubmittedAt = DateTime.UtcNow,
            };
            db.ServiceRequests.Add(pending);
            await db.SaveChangesAsync();
            pendingId = pending.ServiceRequestId;
        }
        var review = await (await staff.GetAsync($"/api/v1/internal/service-requests/{pendingId}"))
            .Content.ReadFromJsonAsync<JsonElement>();
        Assert.False(review.GetProperty("viewer").GetProperty("canDecide").GetBoolean());
        Assert.Equal("no-active-agreement",
            review.GetProperty("viewer").GetProperty("blockedReason").GetString());

        var approveResponse = await staff.PostAsJsonAsync($"/api/v1/internal/service-requests/{pendingId}/decision",
            new
            {
                kind = "approve",
                addendum = new { fileName = "addendum.pdf", sizeBytes = 120_000, attachmentId = (await TestDocuments.UploadInternalAsync(staff, "service-addendum", "addendum.pdf")).GetProperty("attachmentId").GetString() },
                note = "",
            });
        Assert.Equal(HttpStatusCode.OK, approveResponse.StatusCode);
        var approve = await approveResponse.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("rejected", approve.GetProperty("status").GetString());
        Assert.Equal("no-active-agreement", approve.GetProperty("decision").GetProperty("reasonId").GetString());
        // …and the trainer's services did not widen.
        var context = await GetJsonAsync($"/api/v1/me/applications/{applicationId}/services/context");
        Assert.Equal(1, context.GetProperty("currentServices").GetArrayLength());
    }

    [Fact]
    public async Task A_rejection_keeps_its_reason_internal_and_notifies_without_it()
    {
        await SignInApplicantAsync();
        var applicationId = await SeedApprovedApplicationAsync("trainer");
        await SeedRoutedEventAsync("EV-0104");
        var created = await PostJsonAsync($"/api/v1/me/applications/{applicationId}/services", new
        {
            service = "question-writer",
            values = new Dictionary<string, object>(),
            attachments = Array.Empty<object>(),
        });
        var requestId = created.GetProperty("requestId").GetString()!;

        using var staff = TestOidc.CreateClient(_configured!);
        await TestOidc.SignInAsync(staff, _tokenEndpoint, "fa-staff");
        await GrantAsync(TestOidc.Subject, RoleCode.Staff);

        // F3/AC-3 — "other" requires its free text.
        var missingText = await staff.PostAsJsonAsync(
            $"/api/v1/internal/service-requests/{requestId}/decision",
            new { kind = "reject", reasonId = "other", reasonText = "" });
        Assert.Equal(HttpStatusCode.BadRequest, missingText.StatusCode);

        const string secretReason = "سبب داخلي لا يصل للمدرب";
        var rejected = await staff.PostAsJsonAsync(
            $"/api/v1/internal/service-requests/{requestId}/decision",
            new { kind = "reject", reasonId = "other", reasonText = secretReason });
        var detail = await rejected.Content.ReadFromJsonAsync<JsonElement>();

        // Internal detail records the reason (F3/AC-3)…
        Assert.Equal(secretReason,
            detail.GetProperty("decision").GetProperty("reasonText").GetString());

        // …and the notification carries none of it (F3/AC-7): the queued
        // email's rendered payload never saw the reason.
        await using var db = _database.CreateContext();
        var queued = await db.OutboxMessages
            .Where(m => m.SystemCode == IntegrationSystems.EmailGateway)
            .ToListAsync();
        Assert.NotEmpty(queued);
        Assert.All(queued, m =>
            Assert.DoesNotContain(secretReason, m.Payload, StringComparison.Ordinal));
    }

    /// <summary>
    /// UAT BUG-005 (`P-385`) and BUG-004 (`P-386`) — the cities are FAST's
    /// Saudi cities by code, the programmes FAST snapshots or «أخرى» named in
    /// words; the API refuses anything else, and reads the answers back as
    /// names.
    /// </summary>
    [Fact]
    public async Task Cities_and_programmes_are_judged_against_their_lists_and_read_by_name()
    {
        var schema = await GetJsonAsync("/api/v1/applications/schema");
        var definitions = schema.GetProperty("fields").EnumerateArray()
            .Select(f => ApplicationFormLogic.Parse(f.GetRawText()))
            .ToList();
        string[] services = ["consultant"];
        IReadOnlyList<string> Failing(params (string Field, object Value)[] answers) =>
            ApplicationFormLogic.MissingOrInvalidFields(
                definitions, services,
                answers.ToDictionary(a => a.Field, a => JsonSerializer.SerializeToElement(a.Value)));
        bool Fails(string field, object value) => Failing((field, value)).Contains(field);

        // Cities: a list of the Kingdom's cities, never free text or a city abroad.
        Assert.False(Fails("inPersonCities", new[] { "city-1", "city-2" }));
        Assert.True(Fails("inPersonCities", "الرياض، جدة"));
        Assert.True(Fails("inPersonCities", new[] { "city-19" }));   // London
        Assert.True(Fails("inPersonCities", new[] { "Riyadh" }));
        Assert.True(Fails("inPersonCities", Array.Empty<string>()));  // mandatory

        // Programmes: a FAST snapshot or «أخرى»; optional.
        const string leadership = "fast:7c1f9a2b-0000-4000-8000-0000000000b2|برنامج القيادة المالية|Financial Leadership";
        Assert.False(Fails("preferredPrograms", new[] { leadership }));
        Assert.False(Fails("preferredPrograms", Array.Empty<string>()));
        Assert.True(Fails("preferredPrograms", new[] { "fa-programs" }));
        Assert.True(Fails("preferredPrograms", new[] { "fast:7c1f9a2b-0000-4000-8000-0000000000b2" }));
        Assert.True(Fails("preferredPrograms", new[] { "fast:x|a|b|c" }));
        // «أخرى» among them must be named, and only then.
        Assert.Contains("preferredProgramsOther", Failing(("preferredPrograms", new[] { leadership, "other" })));
        Assert.DoesNotContain("preferredProgramsOther", Failing(("preferredPrograms", new[] { leadership })));
        Assert.DoesNotContain("preferredProgramsOther", Failing(
            ("preferredPrograms", new[] { leadership, "other" }),
            ("preferredProgramsOther", "ملتقى التمويل السنوي")));

        // Read back as names — the snapshot's, the city table's, and the words
        // typed for «أخرى» in its place.
        var programmes = definitions.Single(d => d.Id == "preferredPrograms");
        var cities = definitions.Single(d => d.Id == "inPersonCities");
        Assert.True(ApplicationFormLogic.IsOtherNaming(
            definitions.Single(d => d.Id == "preferredProgramsOther"), definitions));
        Assert.Equal("برنامج القيادة المالية، ملتقى التمويل السنوي", ApplicationFormLogic.OtherAnswerText(
            programmes, definitions, new Dictionary<string, JsonElement>
            {
                ["preferredPrograms"] = JsonSerializer.SerializeToElement(new[] { leadership, "other" }),
                ["preferredProgramsOther"] = JsonSerializer.SerializeToElement("ملتقى التمويل السنوي"),
            }));
        Assert.Equal("برنامج القيادة المالية، أخرى", ApplicationFormLogic.DisplayText(
            programmes, JsonSerializer.SerializeToElement(new[] { leadership, "other" })));
        Assert.Equal("الرياض، جدة", ApplicationFormLogic.DisplayText(
            cities, JsonSerializer.SerializeToElement(new[] { "city-1", "city-2" })));
    }

    [Fact]
    public async Task A_submission_with_typed_cities_is_refused_and_a_listed_one_is_stored_as_codes()
    {
        await SignInApplicantAsync();
        await PostJsonAsync("/api/v1/me/applications/draft/start", null);
        await SeedAllAttachmentsAsync();
        var values = await CompleteValuesForAsync("trainer");
        values["inPersonCities"] = "الرياض، جدة";

        var refused = await _client.PostAsJsonAsync("/api/v1/me/applications/submit", new
        {
            services = new[] { "trainer" },
            values,
        });
        Assert.Equal(HttpStatusCode.BadRequest, refused.StatusCode);
        var problem = await refused.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(new[] { "inPersonCities" }, problem.GetProperty("fieldErrors").EnumerateArray()
            .Select(e => e.GetString()).ToArray());

        values["inPersonCities"] = new[] { "city-1", "city-3" };
        values["preferredPrograms"] = new[]
        {
            "fast:7c1f9a2b-0000-4000-8000-0000000000b2|برنامج القيادة المالية|Financial Leadership",
        };
        var submitted = await PostJsonAsync("/api/v1/me/applications/submit", new
        {
            services = new[] { "trainer" },
            values,
        });
        await using var db = _database.CreateContext();
        var application = await db.Applications.SingleAsync(
            a => a.Reference == submitted.GetProperty("reference").GetString());
        var stored = await db.ApplicationFieldValues
            .Where(v => v.ApplicationId == application.ApplicationId
                && (v.FieldCode == "inPersonCities" || v.FieldCode == "preferredPrograms"))
            .ToDictionaryAsync(v => v.FieldCode, v => v.Value);
        Assert.Equal("[\"city-1\",\"city-3\"]", stored["inPersonCities"]);
        // The programme is stored WITH its names, so FAST renaming it changes nothing here.
        Assert.Contains("برنامج القيادة المالية", JsonSerializer.Deserialize<string[]>(stored["preferredPrograms"])![0],
            StringComparison.Ordinal);
    }

    [Fact]
    public async Task A_submission_stores_the_identity_FAST_verified_not_the_one_the_client_sent()
    {
        /*
         * `P-392` — security test, Identity Spoofing: the draft and submit paths
         * stored whatever identity the client sent, though the schema marks it
         * `sso-profile`. Where FAST holds a value, FAST's is stored; `gender`,
         * which FAST never sends, stays the applicant's to answer.
         */
        await SignInApplicantAsync();
        await PostJsonAsync("/api/v1/me/applications/draft/start", null);
        await SeedFastIdentityAsync();
        await SeedAllAttachmentsAsync();
        var values = await CompleteValuesForAsync("trainer");
        values["idNumber"] = "2999999999";
        values["dateOfBirth"] = "1980-01-01";
        values["gender"] = "female";

        var submitted = await PostJsonAsync("/api/v1/me/applications/submit", new
        {
            services = new[] { "trainer" },
            values,
        });

        await using var db = _database.CreateContext();
        var application = await db.Applications.SingleAsync(
            a => a.Reference == submitted.GetProperty("reference").GetString());
        var stored = await db.ApplicationFieldValues
            .Where(v => v.ApplicationId == application.ApplicationId)
            .ToDictionaryAsync(v => v.FieldCode, v => v.Value);
        Assert.Equal("\"1105419996\"", stored["idNumber"]);
        Assert.Equal("\"1999-10-22\"", stored["dateOfBirth"]);
        Assert.Equal("\"female\"", stored["gender"]);
    }

    [Fact]
    public async Task A_draft_cannot_store_a_verified_identity_field_through_the_client_or_an_entry()
    {
        await SignInApplicantAsync();
        await PostJsonAsync("/api/v1/me/applications/draft/start", null);
        await SeedFastIdentityAsync();
        var schema = await GetJsonAsync("/api/v1/applications/schema");
        var repeatable = schema.GetProperty("sections").EnumerateArray()
            .First(s => s.TryGetProperty("repeatable", out _))
            .GetProperty("id").GetString()!;

        // An entry is written before the flat values and wins over them — so
        // a locked code smuggled into one must not land either.
        await PostJsonAsync("/api/v1/me/applications/draft", new
        {
            services = new[] { "trainer" },
            values = new Dictionary<string, object> { ["idNumber"] = "2999999999" },
            entries = new Dictionary<string, object[]>
            {
                [repeatable] = [new { entryId = "e-1", values = new Dictionary<string, object> { ["idNumber"] = "2888888888" } }],
            },
        });

        await using var db = _database.CreateContext();
        var stored = await db.ApplicationFieldValues
            .Where(v => v.FieldCode == "idNumber")
            .Select(v => v.Value)
            .ToListAsync();
        Assert.Equal(["\"1105419996\""], stored);
    }

    /* ── helpers ───────────────────────────────────────────────────────────── */

    /// <summary>The identity FAST verified for the signed-in applicant.</summary>
    private async Task SeedFastIdentityAsync()
    {
        await using var db = _database.CreateContext();
        var user = await db.Users.SingleAsync(u => u.ExternalIdentityId == TestOidc.Subject);
        db.FastProfiles.Add(new FastProfileReplica
        {
            UserId = user.UserId,
            FastUserId = Guid.NewGuid().ToString(),
            IdNumber = "1105419996",
            DateOfBirth = new DateTime(1999, 10, 22),
            LastSyncedAt = DateTime.UtcNow,
        });
        await db.SaveChangesAsync();
    }

    /// <summary>Builds a complete value set for one service FROM the served
    /// schema — the same rows the validator reads, so the fixture cannot
    /// drift from the form.</summary>
    private async Task<Dictionary<string, object?>> CompleteValuesForAsync(string service)
    {
        var schema = await GetJsonAsync("/api/v1/applications/schema");
        var values = new Dictionary<string, object?>();
        foreach (var field in schema.GetProperty("fields").EnumerateArray())
        {
            if (field.TryGetProperty("visibleFor", out var visibleFor)
                && !visibleFor.EnumerateArray().Any(s => s.GetString() == service))
            {
                continue;
            }
            var id = field.GetProperty("id").GetString()!;
            var type = field.GetProperty("type").GetString();
            var hasPattern = field.TryGetProperty("validation", out var validation)
                && validation.TryGetProperty("pattern", out _);
            values[id] = type switch
            {
                "checkbox" => true,
                "date" => "2020-01-15",
                "number" => "8",
                "select" => field.GetProperty("options")[0].GetProperty("value").GetString(),
                "multi-select" => new[]
                {
                    field.GetProperty("options")[0].GetProperty("value").GetString(),
                },
                // A patterned field needs a value that satisfies ITS pattern —
                // the identity field's rule (`D-01`) is not the social link's.
                _ when hasPattern => TestFormValues.Patterned(id),
                _ => "قيمة تجريبية",
            };
        }
        return values;
    }

    /// <summary>`G26` keeps the upload endpoint closed, so the required files
    /// are seeded as the stored rows a future upload will create.</summary>
    private async Task SeedAllAttachmentsAsync(Func<AttachmentRule, bool>? include = null)
    {
        await using var db = _database.CreateContext();
        var draft = await db.Applications.SingleAsync(a => a.Status == "draft");
        foreach (var rule in await db.AttachmentRules.Where(r => r.SchemaVersion == FormSchemaVersions.Current).ToListAsync())
        {
            if (include is not null && !include(rule))
            {
                continue;
            }
            db.ApplicationAttachments.Add(new ApplicationAttachment
            {
                ApplicationAttachmentId = Guid.NewGuid(),
                ApplicationId = draft.ApplicationId,
                RuleCode = rule.RuleCode,
                FileName = TestFormValues.FileNameFor(rule),
                SizeBytes = 100_000,
            });
        }
        await db.SaveChangesAsync();
    }

    private async Task<Guid> SeedSubmittedApplicationAsync()
    {
        await using var db = _database.CreateContext();
        var user = await db.Users.SingleAsync(u => u.ExternalIdentityId == TestOidc.Subject);
        var application = new Application
        {
            ApplicationId = Guid.NewGuid(),
            ApplicantUserId = user.UserId,
            SchemaVersion = FormSchemaVersions.Current,
            Reference = "EH-2026-00042",
            Status = "submitted",
            Origin = "self_service",
            CreatedAt = DateTime.UtcNow,
            SubmittedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow,
        };
        db.Applications.Add(application);
        db.ApplicationServices.Add(new ApplicationServiceEntry
        {
            ApplicationServiceId = Guid.NewGuid(),
            ApplicationId = application.ApplicationId,
            Service = "trainer",
            Outcome = "pending",
        });
        await db.SaveChangesAsync();
        return application.ApplicationId;
    }

    private async Task<Guid> SeedApprovedApplicationAsync(
        string acceptedService, bool withActiveAgreement = true)
    {
        await using var db = _database.CreateContext();
        var user = await db.Users.SingleAsync(u => u.ExternalIdentityId == TestOidc.Subject);
        var application = new Application
        {
            ApplicationId = Guid.NewGuid(),
            ApplicantUserId = user.UserId,
            SchemaVersion = FormSchemaVersions.Current,
            Reference = "EH-2026-00007",
            Status = "approved",
            Origin = "self_service",
            CreatedAt = DateTime.UtcNow,
            SubmittedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow,
        };
        db.Applications.Add(application);
        db.ApplicationServices.Add(new ApplicationServiceEntry
        {
            ApplicationServiceId = Guid.NewGuid(),
            ApplicationId = application.ApplicationId,
            Service = acceptedService,
            Outcome = "accepted",
            DecidedAt = DateTime.UtcNow,
        });
        // RB-03 — an accredited trainer normally holds a signed agreement; a
        // service request without one is rejected automatically.
        if (withActiveAgreement)
        {
            db.Agreements.Add(new Agreement
            {
                AgreementId = Guid.NewGuid(),
                TrainerUserId = user.UserId,
                ApplicationId = application.ApplicationId,
                Reference = $"EH-AGR-{Guid.NewGuid():N}"[..20],
                Status = AgreementStatuses.Active,
                FieldValues = "{}",
                CreatedBy = user.UserId,
                CreatedAt = DateTime.UtcNow,
            });
        }
        await db.SaveChangesAsync();
        return application.ApplicationId;
    }

    /// <summary>Routes one event to its record subject with an approved
    /// template, so a raise lands in the log and the outbox.</summary>
    private async Task SeedRoutedEventAsync(string eventCode)
    {
        await using var db = _database.CreateContext();
        var author = new AppUser
        {
            UserId = Guid.NewGuid(),
            ExternalIdentityId = $"seed-admin-{Guid.NewGuid():N}",
            Email = "seed-admin@fa.test",
            FullNameAr = "مشرف",
            FullNameEn = "Admin",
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
            Code = $"TPL-{eventCode}",
            SubjectAr = "إشعار: {{referenceNumber}}",
            SubjectEn = "Notice: {{referenceNumber}}",
            BodyAr = "مرحبًا {{recipientName}}، تم تحديث طلبك {{referenceNumber}}.",
            BodyEn = "Hello {{recipientName}}, your application {{referenceNumber}} was updated.",
            Placeholders = """["recipientName","referenceNumber"]""",
            Version = 1,
            Status = TemplateStatuses.Approved,
            UpdatedAt = DateTime.UtcNow,
            UpdatedBy = author.UserId,
        };
        db.NotificationTemplates.Add(template);
        // P-372 — the seeded routing gives way to the test's own.
        await db.NotificationMatrixRows.Where(r => r.EventCode == eventCode).ExecuteDeleteAsync();
        db.NotificationMatrixRows.Add(new NotificationMatrixRow
        {
            RowId = Guid.NewGuid(),
            EventCode = eventCode,
            TemplateId = template.TemplateId,
            Audience = """["record_subject"]""",
            IsActive = true,
        });
        await db.SaveChangesAsync();
    }


    /// <summary>
    /// Grants a platform role, the way the CAP-08 screen does. Feature
    /// permissions are read from `USER_ROLE` per request (not from the
    /// session snapshot), so granting after sign-in is enough — and it is
    /// how a real administrator hands out access mid-session.
    /// </summary>
    private async Task GrantAsync(string externalId, RoleCode role)
    {
        await using var db = _database.CreateContext();
        var user = await db.Users.SingleAsync(u => u.ExternalIdentityId == externalId);
        var roleRow = await db.Roles.SingleAsync(r => r.Code == role);
        if (await db.UserRoles.AnyAsync(ur => ur.UserId == user.UserId && ur.RoleId == roleRow.RoleId))
        {
            return;
        }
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
        var payload = await response.Content.ReadAsStringAsync();
        Assert.True(
            response.StatusCode == HttpStatusCode.OK,
            $"Expected 200 from {path}, got {(int)response.StatusCode}: {payload}");
        return JsonSerializer.Deserialize<JsonElement>(payload);
    }
}
