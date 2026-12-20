namespace ExpertHub.Infrastructure.Notifications;

/// <summary>
/// Which header and footer frame an email (`P-404`). The owner's Notion
/// «Email Notification Matrix» splits the emails between two identities: the
/// 35 trainer-facing emails of the وصل initiative, each in one of its five
/// stages, and everything else under the Academy's unified template. Each
/// وصل stage has its own header and footer — the footer carries the وصل
/// team's signature — on the Academy CDN.
/// </summary>
/// <remarks>
/// Keyed by template code (the Notion «Notification ID»), so a System
/// Administrator editing a template's wording never changes its frame. The
/// lists mirror the Notion formula «هوية الإيميل» and the column «مرحلة وصل»
/// as read on 2026-12-17; نلتقي has its images but no email yet. A code not
/// listed — including every template added later — gets the unified frame.
/// The CDN folder names (<c>Wesl</c>, <c>greating</c>, <c>lunghing</c>) are
/// the CDN's own and are kept as uploaded.
/// </remarks>
public static class EmailBranding
{
    private const string UnifiedBase = "https://cdn.fa.gov.sa/facdn-container/Emails/Templates/Unified/v1/";
    private const string WaslBase = "https://cdn.fa.gov.sa/facdn-container/Expert-hub/Wesl/";

    /// <summary>The Academy's unified frame, for every email outside وصل.</summary>
    public static readonly EmailFrame Unified = new(
        UnifiedBase + "EmailHeader.jpg", UnifiedBase + "EmailFooter.jpg", "Header", "Footer");

    private static readonly EmailFrame Welcome = Wasl("Welcoming", "نرحب بك");
    private static readonly EmailFrame Prepare = Wasl("greating", "نهيئك");
    private static readonly EmailFrame Launch = Wasl("lunghing", "ننطلق");
    private static readonly EmailFrame Advance = Wasl("upgrade", "نرتقي");

    /// <summary>The نلتقي stage: on the CDN, not yet given an email.</summary>
    public static readonly EmailFrame Meet = Wasl("Meet", "نلتقي");

    private static readonly Dictionary<string, EmailFrame> ByTemplate = Build(
        (Welcome, ["E-021", "E-024", "E-026", "E-028", "E-031", "E-032", "E-033", "E-034",
            "E-035", "E-036", "E-037", "E-073", "E-074"]),
        (Prepare, ["E-038", "E-061", "E-062", "E-068", "E-070"]),
        (Launch, ["E-042", "E-043", "E-044", "E-046", "E-047", "E-052", "E-054", "E-055",
            "E-071", "E-076", "E-077"]),
        (Advance, ["E-040", "E-053", "E-056", "E-059", "E-063", "E-075"]));

    /// <summary>The template codes that carry the وصل identity.</summary>
    public static IReadOnlyCollection<string> WaslTemplateCodes => ByTemplate.Keys;

    /// <summary>The frame for a template; the unified one when the code is
    /// unknown or absent.</summary>
    public static EmailFrame For(string? templateCode) =>
        templateCode is not null && ByTemplate.TryGetValue(templateCode, out var frame) ? frame : Unified;

    private static EmailFrame Wasl(string folder, string stage) => new(
        $"{WaslBase}{folder}/header.jpeg", $"{WaslBase}{folder}/footer.jpeg",
        $"وصل — {stage}", "وصل — فريق علاقات الشركاء والمدربين");

    private static Dictionary<string, EmailFrame> Build(params (EmailFrame Frame, string[] Codes)[] stages)
    {
        var map = new Dictionary<string, EmailFrame>(StringComparer.Ordinal);
        foreach (var (frame, codes) in stages)
        {
            foreach (var code in codes)
            {
                map.Add(code, frame); // Add, not the indexer: a code in two stages fails at startup.
            }
        }
        return map;
    }
}

/// <summary>An email's header and footer images, with their alternative text.</summary>
public sealed record EmailFrame(string HeaderUrl, string FooterUrl, string HeaderAlt, string FooterAlt);
