using ExpertHub.Core.Domain;

namespace ExpertHub.Infrastructure.Notifications;

/// <summary>
/// Which header and footer frame an email (`P-404`). The owner's Notion
/// «Email Notification Matrix» splits the emails between two identities: the
/// trainer-facing emails of the وصل initiative, each in one of its five
/// stages, and everything else under the Academy's unified template. Each
/// وصل stage has its own header and footer — the footer carries the وصل
/// team's signature — on the Academy CDN.
/// </summary>
/// <remarks>
/// Which template is in which stage is <i>data</i>: `NOTIFICATION_TEMPLATE.
/// brand_stage`, set by the System Administrator on the templates screen and
/// seeded from Notion by migration <c>M62EmailBrandStage</c>. Only the five
/// stages and their images are fixed here. The CDN folder names
/// (<c>Wesl</c>, <c>greating</c>, <c>lunghing</c>) are the CDN's own and are
/// kept as uploaded; file names are lowercase because the CDN is
/// case-sensitive.
/// </remarks>
public static class EmailBranding
{
    private const string UnifiedBase = "https://cdn.fa.gov.sa/facdn-container/Emails/Templates/Unified/v1/";
    private const string WaslBase = "https://cdn.fa.gov.sa/facdn-container/Expert-hub/Wesl/";

    /// <summary>The Academy's unified frame, for every email outside وصل.</summary>
    public static readonly EmailFrame Unified = new(
        UnifiedBase + "EmailHeader.jpg", UnifiedBase + "EmailFooter.jpg", "Header", "Footer");

    private static readonly Dictionary<string, EmailFrame> ByStage = new(StringComparer.Ordinal)
    {
        [EmailBrandStages.Welcome] = Wasl("Welcoming", "نرحب بك"),
        [EmailBrandStages.Prepare] = Wasl("greating", "نهيئك"),
        [EmailBrandStages.Meet] = Wasl("Meet", "نلتقي"),
        [EmailBrandStages.Launch] = Wasl("lunghing", "ننطلق"),
        [EmailBrandStages.Advance] = Wasl("upgrade", "نرتقي"),
    };

    /// <summary>The frame for a stage; the unified one when there is none,
    /// or when an old outbox payload names one no longer known.</summary>
    public static EmailFrame For(string? brandStage) =>
        brandStage is not null && ByStage.TryGetValue(brandStage, out var frame) ? frame : Unified;

    private static EmailFrame Wasl(string folder, string stage) => new(
        $"{WaslBase}{folder}/header.jpeg", $"{WaslBase}{folder}/footer.jpeg",
        $"وصل — {stage}", "وصل — فريق علاقات الشركاء والمدربين");
}

/// <summary>An email's header and footer images, with their alternative text.</summary>
public sealed record EmailFrame(string HeaderUrl, string FooterUrl, string HeaderAlt, string FooterAlt);
