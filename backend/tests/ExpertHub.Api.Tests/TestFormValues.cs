namespace ExpertHub.Api.Tests;

/// <summary>
/// A value that satisfies a patterned form field's OWN rule — the identity
/// field's (`D-01`) is not the social link's, and since `dm-gap-01.2026-10-28`
/// (J-01/F1 AC-6, BUG-015) an Arabic name, an English name, a LinkedIn link
/// and a free-text field each have one of their own.
/// </summary>
internal static class TestFormValues
{
    internal static string Patterned(string fieldId) => fieldId switch
    {
        "idNumber" => "1012345678",
        "linkedin" => "https://www.linkedin.com/in/profile",
        "personalWebsite" or "portfolioLinks" => "https://example.com/profile",
        _ when fieldId.EndsWith("NameEn", StringComparison.Ordinal) => "Test",
        _ when fieldId.EndsWith("NameAr", StringComparison.Ordinal) => "تجربة",
        // Free text that must contain letters, and the list of cities.
        _ => "قيمة تجريبية",
    };

    /// <summary>
    /// A stored file name the rule actually accepts. Seeded rows used to be
    /// <c>{rule}.pdf</c> for every rule, the photo included; since BUG-066 the
    /// submit gate re-checks a stored file's format, so a PDF «photo» is refused
    /// as it would be on upload.
    /// </summary>
    internal static string FileNameFor(ExpertHub.Core.Domain.AttachmentRule rule) =>
        $"{rule.RuleCode}.{(System.Text.Json.JsonSerializer.Deserialize<string[]>(rule.AcceptedFormats) ?? ["pdf"]).FirstOrDefault() ?? "pdf"}";
}
