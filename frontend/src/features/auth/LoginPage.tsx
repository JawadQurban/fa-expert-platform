import { useEffect, useRef, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { Button, Icon } from '@ds/primitives';
import { Typography } from '@ds/primitives/Typography/Typography';
import { Alert, Loading } from '@ds/composite';
import { Container, Section } from '@ds/layout';
import { useLocale } from '@i18n/LocaleProvider';
import { expertHubPaths } from '../../app/router/paths';
import { useExpertHubAuth } from '../../app/auth/AuthProvider';
import { consumeSessionExpiredFlag } from '../../app/auth/devSsoAdapter';
import { getShellContent } from '../../shared/content/shell.content';
import styles from './AuthPages.module.css';

/**
 * Expert Hub login page (`/expert-hub/login`). **Academy SSO is the only way
 * in** (`P-177`, owner ruling 2026-08-30): the page renders exactly one
 * sign-in action, which begins the SSO flow via `startSso(returnUrl)` — no
 * credential form, no password, no login database (`DECISIONS.md` P-04,
 * `BR-0808`), and no development persona picker.
 *
 * **Portal-first, silent (`P-178`)**: FAST's model is that users sign in on
 * the Academy testing portal and are then sent to Expert Hub; the portal
 * login leaves a session at the STS, so when the real adapter is active this
 * page **auto-starts** the SSO handshake — the STS recognizes the session and
 * returns without showing a second login screen. A user who arrives with no
 * STS session simply sees FAST's own login instead. While the redirect is
 * under way the page shows only the redirecting status (`P-395` reverses the
 * always-visible button of `P-178`), but a blocked handshake must not strand
 * the user: if the browser is still here after `REDIRECT_FALLBACK_MS`, or the
 * handshake fails to start, the sign-in button comes back.
 *
 * While the development placeholder adapter is active (no API/OIDC client
 * configured — `P-168`), nothing auto-starts; the same single button performs
 * the placeholder sign-in and a visible notice says so; the placeholder's
 * role comes from `VITE_EXPERT_HUB_DEV_ROLE`, never from a control here.
 *
 * Return-URL handling: `?returnUrl=` (set by the route guards) is carried
 * through the flow so the user lands back on the page they attempted after
 * signing in. Session-expiry: a one-shot flag surfaces a "session expired"
 * notice when the guard bounced an expired session here.
 */
/**
 * How long the redirecting status stands alone before the sign-in button
 * returns as the fallback. A working handshake leaves the page well inside
 * this; one still here after it has been blocked or has stalled.
 */
export const REDIRECT_FALLBACK_MS = 5000;

export default function LoginPage() {
  const { locale } = useLocale();
  const c = getShellContent(locale).login;
  const [params] = useSearchParams();
  const { startSso, isPlaceholderAuth, isAuthenticated } = useExpertHubAuth();
  const [sessionExpired] = useState(() => consumeSessionExpiredFlag());
  // Default to the role-resolved entry: staff land internal, trainers on
  // Portal Home. A guard-supplied ?returnUrl= still wins.
  const returnUrl = params.get('returnUrl') ?? expertHubPaths.home;

  useEffect(() => {
    document.title = c.documentTitle;
  }, [c.documentTitle]);

  /**
   * P-178 — the silent handshake, attempted once per visit to this page. Real
   * adapter only: auto-starting the placeholder would sign the tests (and any
   * dev build) in by merely rendering the page.
   */
  const attemptedAutoSso = useRef(false);
  // The placeholder never redirects on its own, so its button is always shown.
  const [redirectStalled, setRedirectStalled] = useState(false);
  useEffect(() => {
    if (isPlaceholderAuth || isAuthenticated || attemptedAutoSso.current) {
      return;
    }
    attemptedAutoSso.current = true;
    // A handshake that cannot even start is a stall: show the fallback now.
    startSso(returnUrl).catch(() => setRedirectStalled(true));
  }, [isPlaceholderAuth, isAuthenticated, startSso, returnUrl]);

  useEffect(() => {
    if (isPlaceholderAuth || redirectStalled) {
      return;
    }
    const timer = window.setTimeout(() => setRedirectStalled(true), REDIRECT_FALLBACK_MS);
    return () => window.clearTimeout(timer);
  }, [isPlaceholderAuth, redirectStalled]);

  const showSsoButton = isPlaceholderAuth || redirectStalled;

  // Already signed in? Skip the login page and go to the return target.
  if (isAuthenticated) {
    return <Navigate to={returnUrl} replace />;
  }

  // `PUB-Login-v2` split card: the side panel names the page, the main panel
  // holds the notices and the one sign-in action. `PUB-Login-Redirecting-v2`:
  // the status stands alone while redirecting, and the button returns only
  // once the redirect has stalled (P-395).
  return (
    <Section aria-labelledby="eh-login-title">
      <Container>
        <div className={styles.split}>
          <div className={styles.side}>
            <span className={styles.brandTile}>
              <Icon name="login-square-01" size="md" tone="inherit" decorative />
            </span>
            <Typography as="h1" id="eh-login-title" variant="display-md">
              {c.title}
            </Typography>
            <Typography as="p" variant="text-md" color="muted">
              {c.body}
            </Typography>
          </div>

          <div className={styles.main}>
            {sessionExpired && (
              <Alert tone="warning" surface="tinted">
                {c.sessionExpiredNotice}
              </Alert>
            )}

            {!isPlaceholderAuth && (
              <div className={styles.busy} role="status">
                <Loading size="sm" label={c.redirectingNotice} aria-hidden="true" />
                <Typography as="p" variant="text-md" weight="medium">
                  {c.redirectingNotice}
                </Typography>
              </div>
            )}

            {showSsoButton && (
              <Button
                variant="primary"
                size="lg"
                fullWidth
                iconStart={<Icon name="login-01" size="md" decorative />}
                onClick={() => void startSso(returnUrl)}
              >
                {c.ssoButtonLabel}
              </Button>
            )}

            {isPlaceholderAuth && (
              <p className={styles.note}>
                <Icon name="information-circle" size="sm" tone="inherit" decorative />
                {c.devNotice}
              </p>
            )}

            <div className={styles.back}>
              <Button variant="tertiary" href={expertHubPaths.landing}>
                {c.backHomeLabel}
              </Button>
            </div>
          </div>
        </div>
      </Container>
    </Section>
  );
}
