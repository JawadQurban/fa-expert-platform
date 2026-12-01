using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ExpertHub.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class M61QualificationDateFloor : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.UpdateData(
                table: "FORM_FIELD",
                keyColumn: "field_id",
                keyValue: new Guid("ff000000-0000-0000-0010-000000000025"),
                column: "definition",
                value: "{\"id\":\"qualificationDate\",\"type\":\"date\",\"sectionId\":\"education\",\"labelAr\":\"تاريخ الحصول على المؤهل\",\"labelEn\":\"Date obtained\",\"requiredFor\":[\"trainer\",\"consultant\",\"content-developer\",\"question-writer\"],\"validation\":{\"minDate\":\"1950-01-01\",\"maxDate\":\"today\"},\"ownership\":\"expert-hub\",\"order\":5}");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.UpdateData(
                table: "FORM_FIELD",
                keyColumn: "field_id",
                keyValue: new Guid("ff000000-0000-0000-0010-000000000025"),
                column: "definition",
                value: "{\"id\":\"qualificationDate\",\"type\":\"date\",\"sectionId\":\"education\",\"labelAr\":\"تاريخ الحصول على المؤهل\",\"labelEn\":\"Date obtained\",\"requiredFor\":[\"trainer\",\"consultant\",\"content-developer\",\"question-writer\"],\"validation\":{\"maxDate\":\"today\"},\"ownership\":\"expert-hub\",\"order\":5}");
        }
    }
}
