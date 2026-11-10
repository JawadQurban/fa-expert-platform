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
