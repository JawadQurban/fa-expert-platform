import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Card, Loading } from '@ds/composite';
import { Typography } from '@ds/primitives/Typography/Typography';
import { Container, Section } from '@ds/layout';
import { useLocale } from '@i18n/LocaleProvider';
import { expertHubPaths } from '../../app/router/paths';
import { useExpertHubAuth } from '../../app/auth/AuthProvider';
import { getShellContent } from '../../shared/content/shell.content';
import { SystemMessage } from '../../shared/components/SystemMessage';
import styles from './AuthPages.module.css';

/**
 * Expert Hub SSO callback (`/expert-hub/auth/callback`). The provider redirects
 * here after authentication; this page finalizes the session via
 * `completeSso(params)` and forwards the user to their return URL. With the real
 * Academy SSO this exchanges the authorization code; with the dev placeholder it
 * finalizes the mock session. A ref-guard ensures it processes exactly once
 * (safe under React StrictMode's double-invoked effects).
 */
export default function AuthCallbackPage() {
  const { locale } = useLocale();
  const c = getShellContent(locale).callback;
  const { completeSso } = useExpertHubAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);
  const processed = useRef(false);

  useEffect(() => {
    document.title = c.documentTitle;
  }, [c.documentTitle]);

  useEffect(() => {
    if (processed.current) {
      return;
    }
    processed.current = true;
    let active = true;
    void completeSso(params)
      .then((returnUrl) => {
        if (active) {
          void navigate(returnUrl, { replace: true });
        }
      })
      .catch(() => {
        if (active) {
          setFailed(true);
        }
      });
    return () => {
      active = false;
    };
    // Run once on mount — completeSso/navigate are stable; `params` is read at
    // mount only (the provider's redirect query does not change afterward).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (failed) {
    // `PUB-Callback-Failed-v2`: the result card with the error halo.
    return (
      <SystemMessage
        title={c.failedTitle}
        titleId="eh-callback-error-title"
        body={c.failedBody}
        actionLabel={c.retryLabel}
        actionHref={expertHubPaths.login}
        tone="error"
      />
    );
  }

  // `PUB-Callback-v2`: a centred result card, the spinner in a halo, the
  // pending line as the page's heading.
  return (
    <Section aria-labelledby="eh-callback-title">
      <Container size="prose">
        <Card effect="shadow" className={styles.resultCard}>
          <div className={styles.result}>
            <span className={styles.halo}>
              <Loading size="xl" label={c.signingIn} />
            </span>
            <Typography as="h1" id="eh-callback-title" variant="display-md" weight="bold">
              {c.signingIn}
            </Typography>
          </div>
        </Card>
      </Container>
    </Section>
  );
}
