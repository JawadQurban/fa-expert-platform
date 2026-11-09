import { useRef, useState, type ReactNode } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Alert, Modal } from '@ds/composite';
import { Avatar, Button, Icon, Typography } from '@ds/primitives';
import type { Locale } from '@/types';
import {
  missingIdentityCardFields,
  type IdentityCardDto,
  type IdentityCardRoleDto,
} from '../trainerSearch.types';
import type { TrainerSearchContent } from '../trainerSearch.content';
import { apiUrl } from '../../../shared/services/apiClient';
import { formatDate } from '../../../shared/formatting';
import brandPattern from '@/assets/icons/background pattern.svg';
import fullLogo from '@/assets/branding/full_logo-ar.svg';
import {
  A4_SHEET_WIDTH_PX,
  PDF_BLOCK_ATTRIBUTE,
  exportIdentityCardPdf,
  identityCardFileName,
  loadPhotoForExport,
} from '../identityCardPdf';
import styles from './IdentityCardPanel.module.css';

/**
 * **J-15/F2 — the Identity Card.**
 *
 * F2/AC-1 is unusually prescriptive: the card is "populated directly from the
 * Trainer Profile fields **per the matrix above, with no additional content or
 * custom wording**". The matrix is Notion's «Identity Card Template Fields»
 * (2026-09-29): a front cover (photo, name, certificates, LinkedIn) and an inner
 * panel of four groups — «نبذة عامة», «الخبرات», «المؤهلات الأكاديمية»,
 * «المجالات ذات العلاقة». This renders exactly those rows, in that order.
 *
 * ⚠️ **Every row comes from the trainer profile.** A row the API sends as
 * `null` (no source) still renders as explicitly unavailable rather than being
 * dropped, so a gap is never hidden.
 *
 * **A dialog** (`P-395`): the card opens from the profile hero's «البطاقة
 * التعريفية» button in a DS `Modal`, which traps focus and returns it to that
 * button. The design's «export unavailable» note is not shipped — the export
 * below works.
 *
 * **PDF export** (BUG-051, `P-387`): the card is drawn into an A4 PDF in the
 * browser (`identityCardPdf.ts`): the same rows as the screen, on a sheet with
 * the Academy's logo over the brand pattern, and no heading, description, gap
 * note or button. It reuses the data this screen already holds; there is no
 * endpoint. The sheet is portalled to `document.body`, outside the dialog, so
 * the capture never inherits the dialog's type or scroll box. ⚠️ The sheet is temporary, built from the design system (owner ruling
 * 2026-11-01), until the owner supplies a branded template.
 */
/**
 * The Experience row. The profile holds it as free text, so it is shown as
 * written; only a purely numeric value reads as a number of years. Parsing free
 * text as a number would render "NaN".
 */
function experienceText(experience: string, content: TrainerSearchContent): string {
  const trimmed = experience.trim();
  return /^[0-9]+$/.test(trimmed) ? content.yearsValue(Number(trimmed)) : trimmed;
}

/** «المسمى — الجهة (من–إلى)», the years through the shared formatter (G-02). */
function roleText(
  role: IdentityCardRoleDto,
  locale: Locale,
  content: TrainerSearchContent
): string {
  const year = (iso: string | null) =>
    iso == null ? null : formatDate(iso, locale, { year: 'numeric' });
  const from = year(role.startedAt);
  const to = role.current ? content.identityCard.current : year(role.endedAt);
  const span = [from, to].filter((part) => part != null).join('–');
  const head = [role.jobTitle, role.organization].filter((part) => part !== '').join(' — ');
  return span === '' ? head : `${head} (${span})`;
}

export function IdentityCardPanel({
  open,
  onClose,
  trainerId,
  card,
  content,
  locale,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  /** The file-name fallback when the card has no name. */
  readonly trainerId: string;
  readonly card: IdentityCardDto;
  readonly content: TrainerSearchContent;
  readonly locale: Locale;
}) {
  const copy = content.identityCard;
  const sheetRef = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);
  const [exportFailed, setExportFailed] = useState(false);
  /**
   * While exporting, the photo the sheet embeds: a `data:` URL, or `null` for the
   * initials when it could not be read. `undefined` — not exporting, so no sheet
   * exists.
   */
  const [exportPhoto, setExportPhoto] = useState<string | null | undefined>(undefined);
  const livePhoto = card.photoUrl == null ? undefined : apiUrl(card.photoUrl);

  const exportPdf = async () => {
    setExporting(true);
    setExportFailed(false);
    try {
      const embedded = livePhoto == null ? null : await loadPhotoForExport(livePhoto);
      // The capture reads the DOM, so the sheet must be mounted first.
      flushSync(() => setExportPhoto(embedded));
      if (sheetRef.current == null) {
        throw new Error('sheet');
      }
      await exportIdentityCardPdf(sheetRef.current, identityCardFileName(card.name, trainerId));
    } catch {
      setExportFailed(true);
    } finally {
      setExportPhoto(undefined);
      setExporting(false);
    }
  };
  const missing = missingIdentityCardFields(card);
  const missingLabels = missing
    .filter((field) => field !== 'photo')
    .map((field) => copy.fields[field as 'relatedFields' | 'socialAccounts']);

  /**
   * One matrix row. `null` ⇒ the platform has nowhere to store it — which is a
   * different statement from an empty list, and is reported as such.
   *
   * The list check is a hand-written guard rather than `Array.isArray`, which
   * widens a `readonly string[]` to `any[]` and loses the element type.
   */
  const isList = (value: readonly string[] | string): value is readonly string[] =>
    typeof value !== 'string';

  const row = (label: string, value: readonly string[] | string | null) => (
    <div key={label} className={styles.row} {...{ [PDF_BLOCK_ATTRIBUTE]: '' }}>
      <dt className={styles.term}>{label}</dt>
      <dd className={styles.value}>
        {value == null ? (
          <span className={styles.missing}>
            <Icon name="note-01" size="sm" tone="primary" decorative />
            <Typography as="span" variant="text-sm" color="muted">
              {copy.missingSource}
            </Typography>
          </span>
        ) : isList(value) ? (
          <ul className={styles.list}>
            {value.map((entry) => (
              <li key={entry} {...{ [PDF_BLOCK_ATTRIBUTE]: '' }}>
                <bdi>{entry}</bdi>
              </li>
            ))}
          </ul>
        ) : (
          <bdi>{value}</bdi>
        )}
      </dd>
    </div>
  );

  const group = (heading: string, rows: readonly ReactNode[]) => (
    <section key={heading} aria-label={heading} className={styles.rows}>
      <Typography as="h3" variant="text-sm" weight="bold" className={styles.groupHead}>
        {heading}
      </Typography>
      <dl className={styles.rows}>{rows}</dl>
    </section>
  );

  const cardBody = (photo: string | undefined) => (
    <div className={styles.card}>
      <div className={styles.photoRow} {...{ [PDF_BLOCK_ATTRIBUTE]: '' }}>
        {/* Keyed on the source, so a swapped-in photo is tried afresh. */}
        <Avatar
          key={photo ?? 'initials'}
          name={card.name}
          src={photo}
          size="xl"
          border
          decorative
        />
        <Typography as="p" variant="text-md" weight="bold">
          {card.name}
        </Typography>
      </div>

      {/* Front cover — certificates and LinkedIn, under the photo and name. */}
      <dl className={styles.rows}>
        {row(copy.fields.certifications, card.certifications)}
        {row(copy.fields.socialAccounts, card.socialAccounts)}
      </dl>

      {/* Inner panel — the matrix's four groups, in its order. */}
      {group(copy.sections.overview, [
        row(copy.fields.sector, card.sector ?? ''),
        row(copy.fields.participationTypes, card.participationTypes),
      ])}
      {group(copy.sections.experience, [
        row(copy.fields.experience, experienceText(card.experience, content)),
        row(
          copy.fields.recentRoles,
          card.recentRoles.map((role) => roleText(role, locale, content))
        ),
      ])}
      {group(copy.sections.academic, [
        row(
          copy.fields.academicQualifications,
          [card.academicQualifications, card.university, card.qualificationYear]
            .filter((part): part is string => part != null && part !== '')
            .join('، ')
        ),
      ])}
      {group(copy.sections.relatedFields, [row(copy.fields.relatedFields, card.relatedFields)])}
    </div>
  );

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={copy.heading}
        dismissLabel={copy.close}
        footer={
          <div className={styles.actions}>
            <Button
              variant="primary"
              size="md"
              loading={exporting}
              iconStart={<Icon name="download-01" size="sm" decorative />}
              onClick={() => void exportPdf()}
            >
              {copy.export}
            </Button>
            <Button variant="tertiary" size="md" onClick={onClose}>
              {copy.close}
            </Button>
          </div>
        }
      >
        <div className={styles.panel}>
          <Typography as="p" variant="text-sm" color="muted">
            {copy.description}
          </Typography>

          {cardBody(livePhoto)}

          {/* `Q19` — name the gaps once, for the person who can report them. */}
          {missingLabels.length > 0 && (
            <Alert tone="warning" surface="tinted" role="note">
              {copy.missingList(missingLabels.join('، '))}
            </Alert>
          )}

          {exportFailed && (
            <Alert tone="error" surface="tinted" role="alert">
              {copy.exportFailed}
            </Alert>
          )}
        </div>
      </Modal>

      {/* The A4 sheet, off screen and only while exporting — outside the dialog. */}
      {exportPhoto !== undefined &&
        createPortal(
          <div className={styles.sheetHost} aria-hidden="true">
            <div ref={sheetRef} className={styles.sheet} style={{ inlineSize: A4_SHEET_WIDTH_PX }}>
              <div
                className={styles.sheetBrand}
                style={{ backgroundImage: `url("${brandPattern}")` }}
              >
                <img className={styles.sheetLogo} src={fullLogo} alt="" />
              </div>
              {cardBody(exportPhoto ?? undefined)}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
