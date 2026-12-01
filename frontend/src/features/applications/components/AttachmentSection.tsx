import { FileUploader } from '@ds/composite';
import type { UploadedFile } from '@ds/composite';
import { Tag, Typography } from '@ds/primitives';
import type { Locale } from '@/types';
import type { ApplicationService } from '../application.types';
import type { ApplicationAttachmentRule, ApplicationFormSchemaDto } from '../applicationForm.types';
import { isRuleRequired, ruleLabel } from '../applicationValidation';
import type { NewApplicationContent } from '../newApplication.content';
import { IconTile } from '../../../shared/workspace/IconTile';
import { UploadedFileLinks } from './UploadedFileLinks';
import styles from './AttachmentSection.module.css';

/**
 * EH-TP-05 step 3 — one approved `FileUploader` per attachment rule relevant to
 * the selected services. Rules and their format/size/count constraints are
 * configuration (`BR-0106` — validated immediately on selection; invalid files
 * surface inline via the uploader's per-file error state). Required-ness
 * follows the `BR-0104` union, shown as a Tag beside each rule.
 *
 * Redesign (`.v2-upl-grid`): each rule is a tinted panel — icon tile, label,
 * tag — in a two-column grid. A rule holding a failed file turns error-tinted
 * and its tag says it needs correcting; the uploader itself states why.
 *
 * Upload/remove side effects belong to the page (which owns the service —
 * production storage + AV remain blocked by `G26`/`G27`).
 */
export function AttachmentSection({
  rules,
  intro = false,
  services,
  files,
  locale,
  content,
  onSelect,
  onRemove,
  fileUrl,
}: {
  readonly schema: ApplicationFormSchemaDto;
  /**
   * The application-level rules to show here (P-395): a section step shows
   * the uploads it houses, the attachments step the ones with no home.
   */
  readonly rules: readonly ApplicationAttachmentRule[];
  /** The attachments step's own introduction, when it is a step of its own. */
  readonly intro?: boolean;
  readonly services: readonly ApplicationService[];
  readonly files: Readonly<Record<string, readonly UploadedFile[]>>;
  readonly locale: Locale;
  readonly content: NewApplicationContent;
  readonly onSelect: (rule: ApplicationAttachmentRule, selected: File[]) => void;
  readonly onRemove: (ruleId: string, fileId: string) => void;
  /** BUG-064 — a stored file's download route, by its id. */
  readonly fileUrl: (fileId: string) => string | null | undefined;
}) {
  return (
    <div className={styles.rules}>
      {intro && (
        <Typography as="p" variant="text-md" color="muted">
          {content.attachmentsStep.intro}
        </Typography>
      )}
      <div className={styles.grid}>
        {rules.map((rule) => {
          const required = isRuleRequired(rule, services);
          const failed = (files[rule.id] ?? []).some((file) => file.status === 'error');
          return (
            <div
              key={rule.id}
              id={`eh-field-attachment-${rule.id}`}
              className={styles.rule}
              data-invalid={failed || undefined}
            >
              <div className={styles.ruleHeader}>
                <IconTile icon="upload-01" tone={failed ? 'error' : 'primary'} />
                <Typography as="h3" variant="text-md" weight="bold" className={styles.ruleTitle}>
                  {ruleLabel(rule, locale)}
                </Typography>
                {failed ? (
                  <Tag variant="error" size="xs">
                    {content.fieldGroup.needsFix}
                  </Tag>
                ) : (
                  <Tag variant={required ? 'warning' : 'neutral'} size="xs">
                    {required
                      ? content.attachmentsStep.requiredTag
                      : content.attachmentsStep.optionalTag}
                  </Tag>
                )}
              </div>
              <FileUploader
                label={ruleLabel(rule, locale)}
                hint={content.attachmentsStep.hint(
                  rule.acceptedFormats.join(locale === 'ar' ? '، ' : ', '),
                  rule.maxSizeMb,
                  rule.maxCount
                )}
                accept={rule.acceptedFormats.map((format) => `.${format}`).join(',')}
                multiple={rule.maxCount > 1}
                variant={rule.maxCount > 1 ? 'multiple' : 'single'}
                requiredField={required}
                files={[...(files[rule.id] ?? [])]}
                onFilesSelected={(selected) => onSelect(rule, selected)}
                onRemove={(fileId) => onRemove(rule.id, fileId)}
                browseLabel={content.attachmentsStep.browseLabel}
                removeLabel={content.attachmentsStep.removeLabel}
              />
              <UploadedFileLinks files={files[rule.id] ?? []} urlOf={fileUrl} content={content} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
