import { useState } from 'react';
import { Modal } from '@ds/composite';
import { Button, Icon, Typography } from '@ds/primitives';
import { useLocale } from '@i18n/LocaleProvider';
import { expertHubPaths } from '../../../app/router/paths';
import { getHomeContent } from '../home.content';
import styles from './CompleteProfilePrompt.module.css';

/** Per browser session and per person: asked once, not on every visit. */
const DISMISSED_KEY = 'eh.completeProfilePrompt.dismissed';

function dismissedKey(userId: string): string {
  return `${DISMISSED_KEY}:${userId}`;
}

// ⚠️ Never throws: a browser with site data blocked must still render the
// page, and the cost of the read failing is at worst one extra prompt.
function wasDismissed(userId: string): boolean {
  try {
    return sessionStorage.getItem(dismissedKey(userId)) === '1';
  } catch {
    return false;
  }
}

function rememberDismissed(userId: string): void {
  try {
    sessionStorage.setItem(dismissedKey(userId), '1');
  } catch {
    // Storage unavailable — the prompt simply shows again next load.
  }
}

/**
 * Asks a trainer the Academy recognises to complete the data Expert Hub still
 * needs (`P-264`, J-14).
 *
 * ⚠️ **Whether to ask is the server's call** — `PortalHomeDto.profileCompletionRequired`
 * (BUG-072). It is true only for somebody who holds the trainer role (granted
 * from the Academy's record, `P-234`), has no Expert Hub trainer file and has
 * never submitted an application — the moment Expert Hub receives their data.
 * It used to be decided here from `establishedInExpertHub === false`, which is
 * true for EVERYONE without a trainer file: people holding only the baseline
 * role, and trainers whose application was already under review, who were
 * asked on every visit with nothing left they could complete.
 *
 * ⚠️ **Asked once per browser session, and dismissible.** «لاحقًا», the close
 * button, Escape and «إكمال البيانات» all settle it for the session — going to
 * the profile and back must not ask again. `sessionStorage`, keyed by the
 * person, rather than `localStorage` on purpose: «not now» means this visit,
 * and a new session asks again while their data really is incomplete. The
 * frontend has no session id of its own (the sign-in session is an HttpOnly
 * cookie), so the browser session is the session.
 */
export function CompleteProfilePrompt({
  required,
  userId,
}: {
  /** From the server — never derived on the page. */
  readonly required: boolean;
  /** Keys the dismissal, so another person in the same tab is still asked. */
  readonly userId: string;
}) {
  const { locale } = useLocale();
  const content = getHomeContent(locale).completeProfile;
  const [dismissed, setDismissed] = useState(() => wasDismissed(userId));
  const open = required && !dismissed;

  const settle = () => {
    rememberDismissed(userId);
    setDismissed(true);
  };

  return (
    <Modal
      open={open}
      onClose={settle}
      title={content.title}
      icon={<Icon name="information-circle" size="sm" decorative />}
    >
      <div className={styles.body}>
        <Typography as="p" variant="text-sm">
          {content.body}
        </Typography>

        <Typography as="p" variant="text-sm" color="muted">
          {content.fromAcademy}
        </Typography>

        <div className={styles.actions}>
          {/* Redesign order: «لاحقًا» first, the primary action at the end. */}
          <Button variant="secondary" onClick={settle}>
            {content.later}
          </Button>
          {/* The application, not the profile: a person owed this prompt has no
              trainer file, so every profile field is locked for them. The new
              application is prefilled from the Academy's record (FAST). */}
          <Button variant="primary" href={expertHubPaths.applicationsNew} onClick={settle}>
            {content.complete}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
