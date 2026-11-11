using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ExpertHub.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddDigitalTrainingCentre : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.InsertData(
                table: "REFERENCE_VALUE",
                columns: new[] { "value_id", "attributes", "code", "is_active", "label_ar", "label_en", "list_code", "sort_order", "source", "synced_at" },
                values: new object[] { new Guid("ac000000-0000-0000-0000-000000000006"), null, "digital-training", true, "مركز التدريب الرقمي", "Digital Training Centre", "assignment-centre", 6, null, null });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DeleteData(
                table: "REFERENCE_VALUE",
                keyColumn: "value_id",
                keyValue: new Guid("ac000000-0000-0000-0000-000000000006"));
        }
    }
}
