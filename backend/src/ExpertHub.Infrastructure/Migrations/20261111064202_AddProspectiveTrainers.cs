using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ExpertHub.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddProspectiveTrainers : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "PROSPECTIVE_TRAINER",
                columns: table => new
                {
                    prospective_id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    request_id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    full_name = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    email = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: true),
                    mobile = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: true),
                    cv_attachment_id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    linked_user_id = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    application_id = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    created_by = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    created_at = table.Column<DateTime>(type: "datetime2", nullable: false),
                    updated_at = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PROSPECTIVE_TRAINER", x => x.prospective_id);
                    table.ForeignKey(
                        name: "FK_PROSPECTIVE_TRAINER_APPLICATION_application_id",
                        column: x => x.application_id,
                        principalTable: "APPLICATION",
                        principalColumn: "application_id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PROSPECTIVE_TRAINER_APP_USER_created_by",
                        column: x => x.created_by,
                        principalTable: "APP_USER",
                        principalColumn: "user_id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PROSPECTIVE_TRAINER_APP_USER_linked_user_id",
                        column: x => x.linked_user_id,
                        principalTable: "APP_USER",
                        principalColumn: "user_id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PROSPECTIVE_TRAINER_ASSIGNMENT_REQUEST_request_id",
                        column: x => x.request_id,
                        principalTable: "ASSIGNMENT_REQUEST",
                        principalColumn: "request_id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_PROSPECTIVE_TRAINER_ATTACHMENT_cv_attachment_id",
                        column: x => x.cv_attachment_id,
                        principalTable: "ATTACHMENT",
                        principalColumn: "attachment_id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.InsertData(
                table: "NOTIFICATION_EVENT",
                columns: new[] { "event_code", "capability_code", "journey_audience_ar", "journey_audience_en", "name_ar", "name_en", "source" },
                values: new object[] { "EV-0517", "CAP-05", "فريق إدارة المدربين.", "The trainer-management team.", "ترشيح مدرب جديد بسيرة ذاتية", "New trainer referred with a CV", "Owner CR 2026-11-11 (UAT BUG-080, J-16)" });

            migrationBuilder.InsertData(
                table: "NOTIFICATION_TEMPLATE",
                columns: new[] { "template_id", "body_ar", "body_en", "code", "placeholders", "status", "subject_ar", "subject_en", "updated_at", "updated_by", "version" },
                values: new object[] { new Guid("3f6b2d8e-91c4-5a7e-b0d2-6e4a8c1f5b93"), "أرفقت الجهة الطالبة السيرة الذاتية لمدرب جديد ({{trainerName}}) مع طلب الإسناد {{referenceNumber}}. يرجى التواصل معه لتسجيله في المنصة واستكمال إجراءات الاعتماد.", "The requesting party attached the CV of a new trainer ({{trainerName}}) to assignment request {{referenceNumber}}. Please contact them to register on the platform and complete accreditation.", "E-079", "[\"trainerName\", \"referenceNumber\"]", "approved", "ترشيح مدرب جديد مع طلب الإسناد {{referenceNumber}}", "New trainer referred on assignment request {{referenceNumber}}", new DateTime(2026, 10, 22, 0, 0, 0, 0, DateTimeKind.Utc), null, 1 });

            migrationBuilder.InsertData(
                table: "NOTIFICATION_MATRIX_ROW",
                columns: new[] { "row_id", "audience", "event_code", "is_active", "template_id" },
                values: new object[] { new Guid("9a1e5c37-4b2d-5f80-8c6e-2d7f9b3a1e54"), "[\"staff\", \"manager\"]", "EV-0517", true, new Guid("3f6b2d8e-91c4-5a7e-b0d2-6e4a8c1f5b93") });

            migrationBuilder.CreateIndex(
                name: "IX_PROSPECTIVE_TRAINER_application_id",
                table: "PROSPECTIVE_TRAINER",
                column: "application_id");

            migrationBuilder.CreateIndex(
                name: "IX_PROSPECTIVE_TRAINER_created_by",
                table: "PROSPECTIVE_TRAINER",
                column: "created_by");

            migrationBuilder.CreateIndex(
                name: "IX_PROSPECTIVE_TRAINER_cv_attachment_id",
                table: "PROSPECTIVE_TRAINER",
                column: "cv_attachment_id");

            migrationBuilder.CreateIndex(
                name: "IX_PROSPECTIVE_TRAINER_linked_user_id",
                table: "PROSPECTIVE_TRAINER",
                column: "linked_user_id");

            migrationBuilder.CreateIndex(
                name: "IX_PROSPECTIVE_TRAINER_request_id_email",
                table: "PROSPECTIVE_TRAINER",
                columns: new[] { "request_id", "email" },
                unique: true,
                filter: "[email] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_PROSPECTIVE_TRAINER_request_id_linked_user_id",
                table: "PROSPECTIVE_TRAINER",
                columns: new[] { "request_id", "linked_user_id" },
                unique: true,
                filter: "[linked_user_id] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_PROSPECTIVE_TRAINER_request_id_mobile",
                table: "PROSPECTIVE_TRAINER",
                columns: new[] { "request_id", "mobile" },
                unique: true,
                filter: "[mobile] IS NOT NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PROSPECTIVE_TRAINER");

            migrationBuilder.DeleteData(
                table: "NOTIFICATION_MATRIX_ROW",
                keyColumn: "row_id",
                keyValue: new Guid("9a1e5c37-4b2d-5f80-8c6e-2d7f9b3a1e54"));

            migrationBuilder.DeleteData(
                table: "NOTIFICATION_EVENT",
                keyColumn: "event_code",
                keyValue: "EV-0517");

            migrationBuilder.DeleteData(
                table: "NOTIFICATION_TEMPLATE",
                keyColumn: "template_id",
                keyValue: new Guid("3f6b2d8e-91c4-5a7e-b0d2-6e4a8c1f5b93"));
        }
    }
}
