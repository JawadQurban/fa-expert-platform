import { useState } from 'react';
import { Alert, Card, Modal } from '@ds/composite';
import { Button, Icon, Tag, Typography } from '@ds/primitives';
import type { Locale } from '@/types';
import { SlaBadge } from '../../../shared/components/SlaBadge';
import type { SlaDto } from '../../../shared/types/sla';
import type { EngagementsContent } from '../engagements.content';
import type { AssignmentOfferDto, OfferResponse } from '../offer.types';
import { PlanDetailsList } from './PlanDetailsList';
import { ProspectusFile } from './ProspectusFile';
import { RequestDescription } from './RequestDescription';
import styles from './OfferCard.module.css';
import { formatNumber } from '../../../shared/formatting';

/**
 * One live assignment offer awaiting this trainer's answer (**J-18/F2/AC-1**).
 *
 * - The **3-day window is rendered, never computed** (P-J4): `responseSla` is
 *   server-decided, because F2/AC-3 makes expiry automatic and a browser that
 *   disagreed about whether three days had passed would answer for the trainer.
 * - Accept and reject are the **only two answers** (`OfferResponse`), and the
 *   card says the decision is final — on rejection the offer leaves for the next
 *   candidate and cannot be recalled.
 * - The request detail is the same `RequestDetailsDto` the engagement later
 *   carries (F1/AC-3), so nothing here is a summary of a summary. The programme
 *   name is single-language data and is rendered as given.
 * - A price the agreement does not carry (`DM-GAP-16`) reads "not set", never 0.
 */

/** The countdown, phrased from the server's `daysRemaining` alone. */
function slaLabel(sla: SlaDto, content: EngagementsContent): string {
  if (sla.daysRemaining < 0) {
    return content.offers.slaExpired;
  }
  return sla.daysRemaining <= 1
    ? content.offers.slaLastDay
    : content.offers.slaRemaining(sla.daysRemaining);
}

/**
 * Redesign (`TR-Eng-Offers-v2`, `.v2-offer`): a two-column card. The main
 * column carries the offer's number, its request index, the response clock,
 * the fee, the programme and the plan facts; the side column the warning that
 * the answer is final and the two answers.
 */
export function OfferCard({
  offer,
  content,
  locale,
  busy,
  onRespond,
  position,
}: {
  readonly offer: AssignmentOfferDto;
  readonly content: EngagementsContent;
  readonly locale: Locale;
  readonly busy: boolean;
  readonly onRespond: (offerId: string, response: OfferResponse) => void;
  /** Its place in the list of open offers, drawn as the number badge. */
  readonly position?: number;
}) {
  const copy = content.offers;
  const [confirming, setConfirming] = useState<OfferResponse | null>(null);
  const price =
    offer.price.amount == null
      ? copy.priceUnavailable
      : `${formatNumber(offer.price.amount, locale)} ${offer.price.currency}`;

  return (
    <Card effect="shadow" className={styles.card}>
      <div className={styles.offer}>
        <div className={styles.offerMain}>
          <div className={styles.top}>
            {position != null && (
              <span className={styles.number} aria-hidden="true">
                {formatNumber(position, locale)}
              </span>
            )}
            <Typography as="span" variant="text-sm" color="muted">
              <bdi>{`${offer.details?.reference ?? offer.requestId} — ${copy.slotLabel(offer.slotNumber)}`}</bdi>
            </Typography>
            {offer.responseSla != null && (
              <SlaBadge
                state={offer.responseSla.state}
                label={slaLabel(offer.responseSla, content)}
              />
            )}
            <Tag variant="information" size="sm">
              {`${copy.priceLabel}: ${price}`}
            </Tag>
          </div>

          <Typography as="h3" variant="text-lg" weight="bold">
            <bdi>{offer.details?.programName ?? offer.details?.reference ?? offer.requestId}</bdi>
          </Typography>

          <Typography as="p" variant="text-sm" color="muted">
            {copy.windowNote}
          </Typography>

          <Typography as="h4" variant="text-md" weight="bold">
            {copy.detailsHeading}
          </Typography>
          <PlanDetailsList details={offer.details} content={content} locale={locale} columns={2} />
          {/* J-18/F1/AC-3 (`BUG-042`) — the request's prospectus, before the answer. */}
          {offer.details?.prospectus != null && (
            <ProspectusFile prospectus={offer.details.prospectus} content={content} />
          )}
          {/* UAT `BUG-079` — or the request, described in writing. */}
          {offer.details?.requestDescription != null && (
            <RequestDescription text={offer.details.requestDescription} content={content} />
          )}
        </div>

        <div className={styles.offerSide}>
          <Alert tone="warning" role="note">
            {copy.irreversibleNote}
          </Alert>

          <div className={styles.answers}>
            <Button
              variant="primary"
              size="md"
              disabled={busy}
              onClick={() => setConfirming('accept')}
            >
              {copy.accept}
            </Button>
            <Button
              variant="secondary"
              size="md"
              disabled={busy}
              onClick={() => setConfirming('reject')}
            >
              {copy.reject}
            </Button>
          </div>
        </div>
      </div>

      {/* UAT `BUG-044` — the answer is final, so it is confirmed before it is sent. */}
      <Modal
        open={confirming != null}
        onClose={() => setConfirming(null)}
        title={confirming == null ? '' : copy.confirmDialog[confirming].title}
        dismissLabel={copy.confirmCancel}
        icon={
          confirming === 'reject' ? (
            <Icon name="cancel-circle" size="sm" tone="error" decorative />
          ) : (
            <Icon name="task-done-01" size="sm" decorative />
          )
        }
        footer={
          <>
            <Button variant="secondary" size="md" onClick={() => setConfirming(null)}>
              {copy.confirmCancel}
            </Button>
            <Button
              variant="primary"
              size="md"
              disabled={busy}
              onClick={() => {
                if (confirming != null) {
                  onRespond(offer.offerId, confirming);
                }
                setConfirming(null);
              }}
            >
              {confirming == null ? '' : copy.confirmDialog[confirming].confirm}
            </Button>
          </>
        }
      >
        <Typography as="p" variant="text-md">
          {confirming == null ? '' : copy.confirmDialog[confirming].body}
        </Typography>
      </Modal>
    </Card>
  );
}
