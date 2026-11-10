import type { UploadedFile } from '@ds/composite';
import { Button } from '@ds/primitives';
import { apiUrl } from '../../../shared/services/apiClient';
import type { NewApplicationContent } from '../newApplication.content';
import styles from './UploadedFileLinks.module.css';

/**
 * BUG-064 — «بعد رفع الملف لا توجد إمكانية لفتحه للتأكد منه»: one «عرض الملف»
 * link per stored file, under the uploader that holds it.
 *
 * The design system's `FileUploader` lists a file by name only and has no
 * open/preview affordance, so the link sits beside it, composed from the DS
 * `Button` — the same plain link to the API's attachment route that
 * `ProspectusFile` uses. The session cookie goes with it and the API decides
 * access (the applicant's own file); a PDF opens inline in a new tab.
 *
 * Only a file the server stored has a route: one still uploading, refused, or
 * from an API that sends no `url` shows no link.
 */
export function UploadedFileLinks({
  files,
  urlOf,
  content,
}: {
  readonly files: readonly UploadedFile[];
  /** The stored file's download route, by the uploader's file id. */
  readonly urlOf: (fileId: string) => string | null | undefined;
  readonly content: NewApplicationContent;
}) {
  const openable = files.flatMap((file) => {
    const url = file.status === 'success' ? urlOf(file.id) : null;
    return url == null || url === '' ? [] : [{ file, href: apiUrl(url) }];
  });
  if (openable.length === 0) {
    return null;
  }
  return (
    <ul className={styles.links}>
      {openable.map(({ file, href }) => (
        <li key={file.id}>
          <Button
            variant="tertiary"
            size="sm"
            href={href}
            target="_blank"
            rel="noreferrer"
            aria-label={content.attachmentsStep.openFileLabel(file.name)}
          >
            {/* Named only when there are several, so each link says which. */}
            {openable.length === 1 ? (
              content.attachmentsStep.openFile
            ) : (
              <>
                {content.attachmentsStep.openFile}: <bdi>{file.name}</bdi>
              </>
            )}
          </Button>
        </li>
      ))}
    </ul>
  );
}
