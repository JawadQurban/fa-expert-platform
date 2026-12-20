using System.Net;
using System.Text;
using System.Text.Json;
using ExpertHub.Infrastructure.Notifications;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace ExpertHub.Api.Tests;

/// <summary>INT-04 through the Notifications Gateway, against a recorded handler.</summary>
public sealed class NotificationsGatewayEmailTests
{
    private static readonly Dictionary<string, string?> Configured = new()
    {
        ["Email:GatewayUrl"] = "https://notifications.example.test/",
        ["Email:Username"] = "expert-hub",
        ["Email:Password"] = "test-only",
    };

    [Fact]
    public void Without_the_password_the_gateway_is_off()
    {
        var settings = new Dictionary<string, string?>(Configured) { ["Email:Password"] = null };
        Assert.False(Gateway(new Recorder(HttpStatusCode.OK), settings).IsConfigured);
    }

    [Fact]
    public async Task An_arabic_email_is_posted_to_NotifyByEmail_with_basic_auth_right_to_left()
    {
        var recorder = new Recorder(HttpStatusCode.OK);
        var result = await Gateway(recorder, Configured).SendAsync(
            new EmailMessage("trainer@example.test", "تم استلام طلبك", "مرحبًا\nرقم الطلب <EH-1>", "ar"),
            CancellationToken.None);

        Assert.True(result.Succeeded, result.ErrorDetail);
        Assert.Equal("https://notifications.example.test/api/v1/Notifications/NotifyByEmail",
            recorder.Uri!.ToString());
        Assert.Equal("Basic " + Convert.ToBase64String(Encoding.UTF8.GetBytes("expert-hub:test-only")),
            recorder.Authorization);
        using var body = JsonDocument.Parse(recorder.Body!);
        Assert.Equal("trainer@example.test", body.RootElement.GetProperty("toReceiver").GetString());
        Assert.Equal("تم استلام طلبك", body.RootElement.GetProperty("subject").GetString());
        var html = body.RootElement.GetProperty("htmlMessage").GetString()!;
        Assert.Contains("dir=\"rtl\"", html, StringComparison.Ordinal);
        Assert.Contains("مرحبًا<br>رقم الطلب &lt;EH-1&gt;", html, StringComparison.Ordinal);
        // The Academy's unified layout, in the recipient's direction.
        Assert.Contains("Unified/v1/EmailHeader.jpg", html, StringComparison.Ordinal);
        Assert.Contains("Unified/v1/EmailFooter.jpg", html, StringComparison.Ordinal);
        Assert.Contains("direction: rtl;", html, StringComparison.Ordinal);
        Assert.DoesNotContain("{dir}", html, StringComparison.Ordinal);
        Assert.DoesNotContain("{Body}", html, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("E-021", "Welcoming")]
    [InlineData("E-038", "greating")]
    [InlineData("E-044", "lunghing")]
    [InlineData("E-040", "upgrade")]
    public void A_wasl_email_is_framed_by_its_stage_header_and_footer(string templateCode, string folder)
    {
        var html = NotificationsGatewayEmail.Html(
            new EmailMessage("trainer@example.test", "s", "b", "ar", templateCode));

        Assert.Contains($"Expert-hub/Wesl/{folder}/header.jpeg", html, StringComparison.Ordinal);
        Assert.Contains($"Expert-hub/Wesl/{folder}/footer.jpeg", html, StringComparison.Ordinal);
        Assert.DoesNotContain("Unified/v1", html, StringComparison.Ordinal);
        Assert.Contains("alt=\"وصل — ", html, StringComparison.Ordinal);
        Assert.DoesNotContain("{Header", html, StringComparison.Ordinal);
        Assert.DoesNotContain("{Footer", html, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("E-001")]
    [InlineData("E-079")]
    [InlineData(null)]
    public void Any_other_email_keeps_the_academy_unified_frame(string? templateCode)
    {
        var html = NotificationsGatewayEmail.Html(
            new EmailMessage("a@example.test", "s", "b", "ar", templateCode));

        Assert.Contains("Unified/v1/EmailHeader.jpg", html, StringComparison.Ordinal);
        Assert.Contains("Unified/v1/EmailFooter.jpg", html, StringComparison.Ordinal);
        Assert.DoesNotContain("Wesl", html, StringComparison.Ordinal);
    }

    [Fact]
    public void The_wasl_identity_covers_exactly_the_35_emails_of_the_notion_matrix()
    {
        // The Notion formula «هوية الإيميل / Email Identity», 2026-12-17.
        string[] notion =
        [
            "E-021", "E-024", "E-026", "E-028", "E-031", "E-032", "E-033", "E-034", "E-035",
            "E-036", "E-037", "E-038", "E-040", "E-042", "E-043", "E-044", "E-046", "E-047",
            "E-052", "E-053", "E-054", "E-055", "E-056", "E-059", "E-061", "E-062", "E-063",
            "E-068", "E-070", "E-071", "E-073", "E-074", "E-075", "E-076", "E-077",
        ];
        Assert.Equal(notion.Order(StringComparer.Ordinal), EmailBranding.WaslTemplateCodes.Order(StringComparer.Ordinal));
    }

    [Fact]
    public void Every_wasl_image_is_a_lowercase_file_on_the_academy_cdn()
    {
        // The CDN is case-sensitive: `Footer.jpeg` would be a 404 in the inbox.
        var frames = EmailBranding.WaslTemplateCodes.Select(EmailBranding.For).Append(EmailBranding.Meet);
        foreach (var url in frames.SelectMany(f => new[] { f.HeaderUrl, f.FooterUrl }))
        {
            Assert.StartsWith("https://cdn.fa.gov.sa/facdn-container/Expert-hub/Wesl/", url, StringComparison.Ordinal);
            Assert.True(url.EndsWith("/header.jpeg", StringComparison.Ordinal)
                || url.EndsWith("/footer.jpeg", StringComparison.Ordinal), url);
        }
    }

    [Fact]
    public async Task A_refusal_is_a_recorded_failure_not_an_exception()
    {
        var result = await Gateway(new Recorder(HttpStatusCode.Unauthorized), Configured).SendAsync(
            new EmailMessage("a@example.test", "s", "b", "ar"), CancellationToken.None);

        Assert.False(result.Succeeded);
        Assert.Equal("Notifications Gateway answered 401.", result.ErrorDetail);
    }

    private static NotificationsGatewayEmail Gateway(Recorder recorder, Dictionary<string, string?> settings) =>
        new(new HttpClient(recorder),
            new ConfigurationBuilder().AddInMemoryCollection(settings).Build(),
            NullLogger<NotificationsGatewayEmail>.Instance);

    private sealed class Recorder(HttpStatusCode status) : HttpMessageHandler
    {
        public Uri? Uri { get; private set; }
        public string? Authorization { get; private set; }
        public string? Body { get; private set; }

        protected override async Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Uri = request.RequestUri;
            Authorization = request.Headers.Authorization?.ToString();
            Body = request.Content is null ? null : await request.Content.ReadAsStringAsync(cancellationToken);
            return new HttpResponseMessage(status);
        }
    }
}
