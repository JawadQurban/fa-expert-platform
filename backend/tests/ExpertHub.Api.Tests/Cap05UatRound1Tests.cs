using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ExpertHub.Core.Domain;
using Microsoft.EntityFrameworkCore;

namespace ExpertHub.Api.Tests;

/// <summary>UAT round 1 — the assignment request form and matching (J-16/J-17).</summary>
public sealed partial class Cap05Tests
{
    /// <summary>
    /// UAT `BUG-074` — a candidate offered THIS request before carries how that
    /// offer ended (declined / expired unanswered), on every list the page
    /// shows beside their name: the engine's ranking, its exclusions and the
    /// manual search, request- and slot-scoped alike.
    /// </summary>
    [Fact]
    public async Task A_candidate_offered_this_request_before_carries_how_that_offer_ended()
    {
        using var staff = await SignInAsync("cap05-bug074-staff", "موظف", RoleCode.Manager);
        using var centre = await SignInAsync("cap05-bug074-centre", "منسق المركز", RoleCode.CentreCoordinator);
        using var trainers = await SeedTrainersAsync(3);
        var requestId = await CreateRequestAsync(centre);
        var eligible = await ApprovePoolAsync(staff, centre, requestId, trainers);

        // The first declines; the second lets the offer lapse. The third was
        // rejected at the pool and never offered anything.
        await PostAsync(trainers.Clients[eligible[0]],
            $"/api/v1/me/assignment-offers/{await CurrentOfferIdAsync(staff, requestId)}/response",
            new { response = "reject" });
        var secondOfferId = Guid.Parse(await CurrentOfferIdAsync(staff, requestId));
        var now = DateTime.UtcNow;
        await SetResponseDueAsync(secondOfferId, now);
        Assert.Equal(1, await SweepAsync(now));

        static Dictionary<string, string?> PreviousOffers(JsonElement list) =>
            list.EnumerateArray().ToDictionary(
                c => c.GetProperty("trainerId").GetString()!,
                c => c.GetProperty("previousOffer").GetString());

        foreach (var runPath in new[]
        {
            $"/api/v1/internal/assignment-requests/{requestId}/matching/run",
            $"/api/v1/internal/assignment-requests/{requestId}/slots/1/matching/run",
        })
        {
            var run = await PostAsync(staff, runPath, null);
            var ranked = PreviousOffers(run.GetProperty("ranked"));
            Assert.Equal("rejected", ranked[eligible[0]]);
            Assert.Equal("expired", ranked[eligible[1]]);
            Assert.Null(ranked[eligible[2]]);
            // The suspended trainer was never offered: excluded, with no history.
            Assert.All(PreviousOffers(run.GetProperty("excluded")).Values, Assert.Null);
        }

        // The manual search says the same beside the name it finds.
        var name = await TrainerNameAsync(eligible[0]);
        var search = await GetAsync(staff,
            $"/api/v1/internal/assignment-requests/{requestId}/matching/candidates?q={Uri.EscapeDataString(name)}");
        Assert.Equal("rejected", PreviousOffers(search.GetProperty("ranked"))[eligible[0]]);
    }

    /// <summary>UAT `BUG-079` — the description travels to the trainer's offer
    /// where the prospectus would be.</summary>
    [Fact]
    public async Task The_offer_carries_the_request_description_when_there_is_no_prospectus()
    {
        using var staff = await SignInAsync("cap05-bug079-offer-staff", "موظف", RoleCode.Manager);
        using var centre = await SignInAsync("cap05-bug079-offer-centre", "منسق المركز", RoleCode.CentreCoordinator);
        using var trainers = await SeedTrainersAsync(3);
        var body = GeneralProgramRequest();
        body["requestType"] = "training-workshop";
        body.Remove("attachmentId");
        body.Remove("attachmentName");
        body["requestDescription"] = "ورشة تطبيقية عن الحوكمة";
        var created = await PostAsync(centre, "/api/v1/internal/assignment-requests/", body);
        var requestId = created.GetProperty("requestId").GetString()!;
        var eligible = await ApprovePoolAsync(staff, centre, requestId, trainers);

        var offers = await GetAsync(trainers.Clients[eligible[0]], "/api/v1/me/assignment-offers");
        var details = offers.EnumerateArray().Single().GetProperty("details");
        Assert.Equal("ورشة تطبيقية عن الحوكمة", details.GetProperty("requestDescription").GetString());
        Assert.Equal(JsonValueKind.Null, details.GetProperty("prospectus").ValueKind);
    }

    /// <summary>
    /// UAT `BUG-080` — a new trainer named by their CV: the team is told, the
    /// request still goes to matching, and the referral is tracked from contact
    /// through linking (by user id, `P-350`) to the application's outcome.
    /// </summary>
    [Fact]
    public async Task A_new_trainer_referred_by_cv_is_tracked_while_the_slot_goes_to_matching()
    {
        using var staff = await SignInAsync("cap05-bug080-staff", "موظف الإسناد", RoleCode.Manager);
        using var centre = await SignInAsync("cap05-bug080-centre", "منسق المركز", RoleCode.CentreCoordinator);
        const string path = "/api/v1/internal/assignment-requests/";
        var cv = (await TestDocuments.UploadInternalAsync(centre, "prospective-trainer-cv", "cv.pdf"))
            .GetProperty("attachmentId").GetString()!;

        var body = GeneralProgramRequest();
        body["prospectiveTrainers"] = new[]
        {
            new { fullName = "خالد الجديد", email = "khaled@example.com", mobile = (string?)null, cvAttachmentId = cv },
        };
        var created = await PostAsync(centre, path, body);
        var requestId = created.GetProperty("requestId").GetString()!;
        // The slot does not wait for them (owner ruling): matching as usual.
        Assert.Equal("matching", created.GetProperty("status").GetString());
        Assert.Equal("not-built", (await GetAsync(staff, $"{path}{requestId}/matching"))
            .GetProperty("pool").GetProperty("status").GetString());

        // The trainer-management team is told — and nothing goes to the address.
        await using (var db = _database.CreateContext())
        {
            var told = await db.NotificationOccurrences.SingleAsync(o => o.EventCode == "EV-0517");
            Assert.Equal(NotificationRoutingStatuses.Routed, told.RoutingStatus);
            Assert.True(told.RecipientCount >= 1);
            Assert.False(await db.OutboxMessages.AnyAsync(m => m.Payload.Contains("khaled@example.com")));
        }

        var list = await GetAsync(staff, $"{path}{requestId}/prospective-trainers");
        var referral = list.EnumerateArray().Single();
        var referralId = referral.GetProperty("prospectiveId").GetString()!;
        Assert.Equal("new", referral.GetProperty("status").GetString());
        Assert.Equal("cv.pdf", referral.GetProperty("cv").GetProperty("fileName").GetString());
        Assert.EndsWith($"/attachments/{cv}", referral.GetProperty("cv").GetProperty("url").GetString(),
            StringComparison.Ordinal);
        // Staff can open the CV.
        var file = await staff.GetAsync($"/api/v1/attachments/{cv}");
        Assert.Equal(HttpStatusCode.OK, file.StatusCode);

        // The team contacted them; a second click finds it already done.
        var contacted = await PostAsync(staff,
            $"{path}{requestId}/prospective-trainers/{referralId}/status", new { status = "contacted" });
        Assert.Equal("contacted", contacted.EnumerateArray().Single().GetProperty("status").GetString());
        var again = await staff.PostAsJsonAsync(
            $"{path}{requestId}/prospective-trainers/{referralId}/status", new { status = "contacted" });
        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);

        // They signed in; staff link them by user id.
        using var person = await SignInAsync("cap05-bug080-person", "خالد الجديد", null);
        Guid personId;
        await using (var db = _database.CreateContext())
        {
            personId = (await db.Users.SingleAsync(u => u.ExternalIdentityId == "cap05-bug080-person")).UserId;
        }
        var unknown = await staff.PostAsJsonAsync(
            $"{path}{requestId}/prospective-trainers/{referralId}/link", new { userId = Guid.NewGuid() });
        Assert.Equal(HttpStatusCode.BadRequest, unknown.StatusCode);
        var linked = await PostAsync(staff,
            $"{path}{requestId}/prospective-trainers/{referralId}/link", new { userId = personId });
        var linkedRow = linked.EnumerateArray().Single();
        Assert.Equal("registered", linkedRow.GetProperty("status").GetString());
        Assert.Equal(personId.ToString(), linkedRow.GetProperty("linkedUserId").GetString());

        // The status follows the application: submitted → applied, approved → accredited.
        var applicationId = Guid.NewGuid();
        await using (var db = _database.CreateContext())
        {
            db.Applications.Add(new Application
            {
                ApplicationId = applicationId,
                ApplicantUserId = personId,
                SchemaVersion = FormSchemaVersions.Current,
                Reference = "EH-2026-80801",
                Status = ApplicationStatuses.Submitted,
                Origin = ApplicationOrigins.InternalNomination,
                CreatedAt = DateTime.UtcNow,
                SubmittedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow,
            });
            await db.SaveChangesAsync();
        }
        var applied = (await GetAsync(staff, $"{path}{requestId}/prospective-trainers")).EnumerateArray().Single();
        Assert.Equal("applied", applied.GetProperty("status").GetString());
        Assert.Equal("EH-2026-80801", applied.GetProperty("applicationReference").GetString());
        await using (var db = _database.CreateContext())
        {
            await db.Applications.Where(a => a.ApplicationId == applicationId)
                .ExecuteUpdateAsync(s => s.SetProperty(a => a.Status, ApplicationStatuses.Approved));
        }
        var accredited = (await GetAsync(staff, $"{path}{requestId}/prospective-trainers")).EnumerateArray().Single();
        Assert.Equal("accredited", accredited.GetProperty("status").GetString());
        await using (var db = _database.CreateContext())
        {
            var row = await db.ProspectiveTrainers.SingleAsync();
            Assert.Equal(ProspectiveTrainerStatuses.Accredited, row.Status);
            Assert.Equal(applicationId, row.ApplicationId);
        }

        // An accredited referral cannot be dropped.
        var drop = await staff.PostAsJsonAsync(
            $"{path}{requestId}/prospective-trainers/{referralId}/status", new { status = "dropped" });
        Assert.Equal(HttpStatusCode.Conflict, drop.StatusCode);
    }

    /// <summary>UAT `BUG-080` — what a referral must carry; a refusal creates nothing.</summary>
    [Fact]
    public async Task A_referral_needs_a_name_a_contact_and_the_requesters_own_cv()
    {
        using var centre = await SignInAsync("cap05-bug080-centre2", "منسق المركز", RoleCode.CentreCoordinator);
        using var other = await SignInAsync("cap05-bug080-other", "منسق آخر", RoleCode.CentreCoordinator);
        const string path = "/api/v1/internal/assignment-requests/";
        var cv = (await TestDocuments.UploadInternalAsync(centre, "prospective-trainer-cv", "cv.pdf"))
            .GetProperty("attachmentId").GetString()!;
        var othersCv = (await TestDocuments.UploadInternalAsync(other, "prospective-trainer-cv", "cv2.pdf"))
            .GetProperty("attachmentId").GetString()!;

        async Task<string> RefusedAsync(params object[] referrals)
        {
            var body = GeneralProgramRequest();
            body["prospectiveTrainers"] = referrals;
            var response = await centre.PostAsJsonAsync(path, body);
            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal("prospectiveTrainers",
                problem.GetProperty("fields").EnumerateArray().Single().GetString());
            return problem.GetProperty("detail").GetString()!;
        }

        Assert.Equal("required-field-missing",
            await RefusedAsync(new { fullName = "بلا تواصل", cvAttachmentId = cv }));
        Assert.Equal("required-field-missing",
            await RefusedAsync(new { fullName = "بلا سيرة", mobile = "0500000000" }));
        Assert.Equal("invalid-field-value",
            await RefusedAsync(new { fullName = "سيرة غيره", mobile = "0500000000", cvAttachmentId = othersCv }));
        Assert.Equal("duplicate-prospective", await RefusedAsync(
            new { fullName = "أ", email = "a@example.com", cvAttachmentId = cv },
            new { fullName = "ب", email = "A@example.com", cvAttachmentId = cv }));

        await using var db = _database.CreateContext();
        Assert.False(await db.AssignmentRequests.AnyAsync());
        Assert.False(await db.ProspectiveTrainers.AnyAsync());
    }

    private async Task<string> TrainerNameAsync(string trainerId)
    {
        await using var db = _database.CreateContext();
        return await (
            from profile in db.TrainerProfiles
            join user in db.Users on profile.UserId equals user.UserId
            where profile.TrainerId == Guid.Parse(trainerId)
            select user.FullNameAr).SingleAsync();
    }

    /// <summary>
    /// UAT `BUG-079` — «برنامج تدريبي خاص» and «ورشة عمل» take EITHER the
    /// prospectus OR a written request description; neither is refused, and
    /// every other type still needs the document.
    /// </summary>
    [Fact]
    public async Task A_private_programme_or_workshop_takes_a_description_instead_of_the_brochure()
    {
        using var centre = await SignInAsync("cap05-bug079", "منسق المركز", RoleCode.CentreCoordinator);
        const string path = "/api/v1/internal/assignment-requests/";

        Dictionary<string, object?> Described(string requestType, string? description)
        {
            var body = GeneralProgramRequest();
            body["requestType"] = requestType;
            body["clientName"] = "جهة العميل";
            body.Remove("attachmentId");
            body.Remove("attachmentName");
            body["requestDescription"] = description;
            return body;
        }

        foreach (var requestType in new[] { "private-program", "training-workshop" })
        {
            // Neither: refused, naming both ways.
            var neither = await centre.PostAsJsonAsync(path, Described(requestType, "  "));
            Assert.Equal(HttpStatusCode.BadRequest, neither.StatusCode);
            var problem = await neither.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal("required-field-missing", problem.GetProperty("detail").GetString());
            Assert.Equal(
                ["attachmentName", "requestDescription"],
                problem.GetProperty("fields").EnumerateArray().Select(f => f.GetString()));

            // A description alone is enough, and it is stored with the request.
            var created = await PostAsync(centre, path, Described(requestType, "ورشة تطبيقية عن الحوكمة"));
            var detail = await GetAsync(centre, $"{path}{created.GetProperty("requestId").GetString()}");
            var form = detail.GetProperty("form");
            Assert.Equal("ورشة تطبيقية عن الحوكمة", form.GetProperty("requestDescription").GetString());
            Assert.True(
                !form.TryGetProperty("attachmentId", out var attachment)
                || attachment.ValueKind == JsonValueKind.Null);

            // The brochure alone still works, as before.
            var withBrochure = GeneralProgramRequest();
            withBrochure["requestType"] = requestType;
            withBrochure["clientName"] = "جهة العميل";
            await PostAsync(centre, path, withBrochure);
        }

        // A file named but not stored is still refused, description or not.
        var unknownFile = Described("training-workshop", "وصف");
        unknownFile["attachmentId"] = Guid.NewGuid().ToString();
        unknownFile["attachmentName"] = "x.pdf";
        var refused = await centre.PostAsJsonAsync(path, unknownFile);
        Assert.Equal(HttpStatusCode.BadRequest, refused.StatusCode);
        Assert.Contains("attachmentId", await refused.Content.ReadAsStringAsync(), StringComparison.Ordinal);

        // Every other type still needs the document itself.
        var general = Described("general-program", "وصف");
        var generalResponse = await centre.PostAsJsonAsync(path, general);
        Assert.Equal(HttpStatusCode.BadRequest, generalResponse.StatusCode);
        Assert.Contains("attachmentName", await generalResponse.Content.ReadAsStringAsync(), StringComparison.Ordinal);

        await using var db = _database.CreateContext();
        Assert.Equal(4, await db.AssignmentRequests.CountAsync());
    }
}
