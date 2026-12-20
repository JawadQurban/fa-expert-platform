using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ExpertHub.Infrastructure.Migrations
{
    /// <summary>P-404 — each template's وصل stage, seeded from the owner's Notion
    /// «Email Notification Matrix» (35 templates); every other template keeps
    /// the Academy's unified frame. Editable afterwards on the templates screen.</summary>
    public partial class M62EmailBrandStage : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "brand_stage",
                table: "NOTIFICATION_TEMPLATE",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("075db772-27e7-5cf7-91ae-321db671f3fe"),
                column: "brand_stage",
                value: "launch");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("142952ed-a9ce-5af2-bb9f-4643f169c7e0"),
                column: "brand_stage",
                value: "launch");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("1b7bf85c-74b0-5828-98eb-067ccae9d612"),
                column: "brand_stage",
                value: "welcome");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("1f3d4334-38a6-5a32-8956-20e46503570d"),
                column: "brand_stage",
                value: "welcome");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("212c220d-7e82-5489-87f6-ee88b51b890a"),
                column: "brand_stage",
                value: "prepare");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("26945866-4bea-5c7f-876c-5227b80ba7cd"),
                column: "brand_stage",
                value: "welcome");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("3b667fa6-a011-5469-8441-1baec028540c"),
                column: "brand_stage",
                value: "launch");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("4333a775-1fbc-532e-8fc5-629b18189078"),
                column: "brand_stage",
                value: "welcome");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("43d4e2f6-4893-57a4-80d0-adad5403f8d5"),
                column: "brand_stage",
                value: "welcome");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("4c5f9336-bed6-5e07-91b5-ea1fe55ef0ef"),
                column: "brand_stage",
                value: "launch");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("4fb9561d-f56a-58fc-a7a3-757904cba23b"),
                column: "brand_stage",
                value: "launch");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("5129d61e-1487-5909-99c5-913f8a1ad7e2"),
                column: "brand_stage",
                value: "launch");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("576bcbe3-7cc1-5a02-90df-2c94d00989f6"),
                column: "brand_stage",
                value: "prepare");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("57bbc3bb-00af-51b1-976a-baa0408e038b"),
                column: "brand_stage",
                value: "prepare");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("5e471bb8-892e-59fd-9a2c-7a1899948bb7"),
                column: "brand_stage",
                value: "launch");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("6eb29e81-a0d2-509e-86f2-6b326a510f59"),
                column: "brand_stage",
                value: "advance");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("6f0835f5-f4ac-5e9a-81bf-c722402eceaf"),
                column: "brand_stage",
                value: "advance");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("7a511e05-b62f-57a9-9b12-e1987dca47e2"),
                column: "brand_stage",
                value: "advance");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("7ab9ee6e-dbb9-57a0-af2b-9612d36a894c"),
                column: "brand_stage",
                value: "welcome");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("7abd7606-acd8-5088-9ae4-ae96d31b1be9"),
                column: "brand_stage",
                value: "launch");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("86d43258-4aeb-5fef-a566-fc0456fbf421"),
                column: "brand_stage",
                value: "welcome");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("8dfad49a-38da-56a0-a446-e1fd320663bd"),
                column: "brand_stage",
                value: "prepare");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("9b0cd31c-c124-5db0-ad41-e0cc422a06f4"),
                column: "brand_stage",
                value: "launch");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("9bc73c01-44ea-5ca6-9e10-6d69852ebc4e"),
                column: "brand_stage",
                value: "welcome");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("9c0bdb16-05f4-5668-bc86-07dfbb63814b"),
                column: "brand_stage",
                value: "advance");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("9ddbc393-f773-5862-aab8-d94d28a5e280"),
                column: "brand_stage",
                value: "launch");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("aea0ea17-8723-5ac8-a052-5397fa38089a"),
                column: "brand_stage",
                value: "welcome");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("cdc7ac91-b27d-59e8-bb9a-82a235b5e70a"),
                column: "brand_stage",
                value: "prepare");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("d058f110-37af-5101-9628-764eb9e1287a"),
                column: "brand_stage",
                value: "advance");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("d30f8f56-6c26-5aeb-a284-03ae0cd6edef"),
                column: "brand_stage",
                value: "welcome");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("dd12b23b-36f6-5c55-b2ac-1cb1c8c492a3"),
                column: "brand_stage",
                value: "welcome");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("df8f3358-16ed-5f99-836b-1f294a7065ab"),
                column: "brand_stage",
                value: "advance");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("e490430b-321c-5775-821e-4f1e5aab06c6"),
                column: "brand_stage",
                value: "welcome");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("f47aef8a-5d65-5887-a8b9-e00f86ed6a7f"),
                column: "brand_stage",
                value: "launch");

            migrationBuilder.UpdateData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("fb0cde34-dc2d-5914-9355-7156c13107a9"),
                column: "brand_stage",
                value: "welcome");

            migrationBuilder.AddCheckConstraint(
                name: "CK_NOTIFICATION_TEMPLATE_brand_stage",
                table: "NOTIFICATION_TEMPLATE",
                sql: "[brand_stage] IS NULL OR [brand_stage] IN ('welcome', 'prepare', 'meet', 'launch', 'advance')");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_NOTIFICATION_TEMPLATE_brand_stage",
                table: "NOTIFICATION_TEMPLATE");

            migrationBuilder.DropColumn(
                name: "brand_stage",
                table: "NOTIFICATION_TEMPLATE");
        }
    }
}
