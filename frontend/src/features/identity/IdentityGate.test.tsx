import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectNoA11yViolations, renderWithProviders, screen, within } from '../../test/test-utils';
import { expertHubPaths } from '../../app/router/paths';
import { IdentityGate } from './IdentityGate';
import type { IdentitySessionDto } from './identity.types';
import {
  IDENTITY_PROVIDER_NOT_CONFIGURED,
  createFailClosedIdentityProvider,
  getIdentityService,
  identityProviderKind,
  setIdentityServiceForTesting,
} from './identityService';
import { createMockIdentityProvider } from './mockIdentityProvider';
import type { MockIdentityProviderOptions } from './mockIdentityProvider';
import { getIdentityContent } from './identity.content';

const content = getIdentityContent('ar');

function injectIdentity(options: MockIdentityProviderOptions = {}) {
  setIdentityServiceForTesting(createMockIdentityProvider({ latencyMs: 0, ...options }));
}

/**
 * P-405 — `/applications/new` is behind sign-in, so no route reaches the gate
 * today. It is kept, and tested, as a component, so it can be re-enabled once
 * Yaqeen works in production.
 */
function renderAsGuest() {
  const onResolved = vi.fn<(session: IdentitySessionDto) => void>();
  return { onResolved, ...renderWithProviders(<IdentityGate onResolved={onResolved} />) };
}

/**
 * ⚠️ MOCK national IDs — the last digit selects the edge case (see
 * `mockIdentityProvider`). These are not real identity numbers.
 */
const ID_YAQEEN_FAILS = '1000000000';
const ID_ACTIVE_TRAINER = '1000000001';
const ID_OPEN_APPLICATION = '1000000002';
const ID_MATCHED_ELIGIBLE = '1000000003';
const ID_NO_MATCH = '1000000004';

/** The local calendar date as `YYYY-MM-DD` — what the gate must send. */
function localIsoToday(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** P-395 — the date of birth is the DS DatePicker; «اليوم» completes a pick. */
async function pickDob(user: ReturnType<typeof renderAsGuest>['user'], label: string) {
  await user.click(screen.getByRole('button', { name: new RegExp(label) }));
  await user.click(
    await screen.findByRole('button', { name: new RegExp(`^${content.datePicker.todayLabel}`) })
  );
}

/** Walk the Yaqeen path with a given id. */
async function verifyWithYaqeen(user: ReturnType<typeof renderAsGuest>['user'], id: string) {
  await user.click(screen.getByRole('radio', { name: content.idTypes['citizen-resident'] }));
  await user.type(screen.getByLabelText(content.yaqeen.nationalIdLabel, { exact: false }), id);
  await pickDob(user, content.yaqeen.dobLabel);
  await user.click(screen.getByRole('button', { name: content.yaqeen.submit }));
}

describe('J-01 — Identity Linking (the prerequisite layer)', () => {
  beforeEach(() => {
    injectIdentity();
  });

  afterEach(() => {
    setIdentityServiceForTesting(null);
  });

  it('opens on the ID-type choice, with no path chosen yet', async () => {
    renderAsGuest();
    expect(
      await screen.findByRole('heading', { level: 2, name: content.heading })
    ).toBeInTheDocument();
    expect(screen.getByText(content.chooseTypePrompt)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: content.yaqeen.submit })).not.toBeInTheDocument();
  });

  it('§3A: the ID type decides the path — foreigners/GCC get no Yaqeen step', async () => {
    const { user } = renderAsGuest();
    await screen.findByRole('heading', { level: 2, name: content.heading });

    await user.click(screen.getByRole('radio', { name: content.idTypes['citizen-resident'] }));
    expect(screen.getByRole('button', { name: content.yaqeen.submit })).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: content.idTypes['foreigner-gcc'] }));
    expect(screen.queryByRole('button', { name: content.yaqeen.submit })).not.toBeInTheDocument();
    // The absence of Yaqeen is explained, not left looking broken.
    expect(screen.getByText(content.manual.description)).toBeInTheDocument();
  });

  it('validates the ID shape before calling Yaqeen', async () => {
    const { user } = renderAsGuest();
    await screen.findByRole('heading', { level: 2, name: content.heading });
    await user.click(screen.getByRole('radio', { name: content.idTypes['citizen-resident'] }));
    await user.type(screen.getByLabelText(content.yaqeen.nationalIdLabel, { exact: false }), '123');
    await user.click(screen.getByRole('button', { name: content.yaqeen.submit }));
    expect(await screen.findByText(content.errors['national-id-format'])).toBeInTheDocument();
    expect(await screen.findByText(content.errors['dob-required'])).toBeInTheDocument();
  });

  /* ── J-01 §5 — the five decision-table rows ────────────────────────────── */

  it('P-395: the DatePicker sends the same local YYYY-MM-DD the date input did', async () => {
    const sent: string[] = [];
    const mock = createMockIdentityProvider({ latencyMs: 0 });
    setIdentityServiceForTesting({
      ...mock,
      verifyWithYaqeen: (input) => {
        sent.push(input.dateOfBirth);
        return mock.verifyWithYaqeen(input);
      },
    });
    const { user } = renderAsGuest();
    await screen.findByRole('heading', { level: 2, name: content.heading });
    await verifyWithYaqeen(user, ID_NO_MATCH);
    await screen.findByText(content.outcomes.noMatchTitle);
    expect(sent).toEqual([localIsoToday()]);
  });

  it('§5: Yaqeen failure blocks progress with a clear error', async () => {
    const { user } = renderAsGuest();
    await screen.findByRole('heading', { level: 2, name: content.heading });
    await verifyWithYaqeen(user, ID_YAQEEN_FAILS);
    expect(await screen.findByText(content.yaqeen.failedTitle)).toBeInTheDocument();
    expect(screen.getByText(content.yaqeen.failedBody)).toBeInTheDocument();
    // No way onward from a failed verification.
    expect(
      screen.queryByRole('button', { name: content.outcomes.continueToForm })
    ).not.toBeInTheDocument();
  });

  it('§5: an active Trainer role is blocked and sent to add a service (J-03, not a new J-01)', async () => {
    const { user } = renderAsGuest();
    await screen.findByRole('heading', { level: 2, name: content.heading });
    await verifyWithYaqeen(user, ID_ACTIVE_TRAINER);
    expect(await screen.findByText(content.outcomes.blockedTrainerTitle)).toBeInTheDocument();
    // Blocked — but with the exit the journey names.
    expect(
      screen.getByRole('link', { name: content.outcomes.blockedTrainerAction })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: content.outcomes.continueToForm })
    ).not.toBeInTheDocument();
  });

  it('§5: an open application is blocked and linked for tracking', async () => {
    const { user } = renderAsGuest();
    await screen.findByRole('heading', { level: 2, name: content.heading });
    await verifyWithYaqeen(user, ID_OPEN_APPLICATION);
    expect(await screen.findByText(content.outcomes.blockedOpenTitle)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: content.outcomes.blockedOpenAction })).toHaveAttribute(
      'href',
      expertHubPaths.applicationDetail('app-011')
    );
  });

  it('§5: a matched account with a closed previous application may apply again', async () => {
    const { user, onResolved } = renderAsGuest();
    await screen.findByRole('heading', { level: 2, name: content.heading });
    await verifyWithYaqeen(user, ID_MATCHED_ELIGIBLE);
    expect(await screen.findByText(content.outcomes.matchedTitle)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: content.outcomes.continueToForm }));
    // Handed up account-linked, so the form may save a draft.
    expect(onResolved).toHaveBeenCalledWith(
      expect.objectContaining({ accountLinked: true, canSaveDraft: true })
    );
  });

  it('§5: no match → the applicant fills the form as a guest', async () => {
    const { user, onResolved } = renderAsGuest();
    await screen.findByRole('heading', { level: 2, name: content.heading });
    await verifyWithYaqeen(user, ID_NO_MATCH);
    expect(await screen.findByText(content.outcomes.noMatchTitle)).toBeInTheDocument();
    // P-395 (J-Identity-NoMatch): the submit endpoint is sign-in only, so the
    // copy says so — it no longer promises an account created at submission.
    expect(screen.getByText(content.outcomes.noMatchBody)).toBeInTheDocument();
    expect(content.outcomes.noMatchBody).toContain('تسجيل الدخول أو إنشاء حساب');
    await user.click(screen.getByRole('button', { name: content.outcomes.continueToForm }));
    expect(onResolved).toHaveBeenCalledWith(
      expect.objectContaining({ accountLinked: false, canSaveDraft: false })
    );
  });

  /* ── the manual path ───────────────────────────────────────────────────── */

  it('§3B: the foreigner/GCC path defers matching to submission', async () => {
    const { user, onResolved } = renderAsGuest();
    await screen.findByRole('heading', { level: 2, name: content.heading });
    await user.click(screen.getByRole('radio', { name: content.idTypes['foreigner-gcc'] }));
    await user.type(
      screen.getByLabelText(content.manual.documentNumberLabel, { exact: false }),
      'P1234567'
    );
    await pickDob(user, content.manual.dobLabel);
    await user.type(
      screen.getByLabelText(content.manual.fullNameLabel, { exact: false }),
      'John Smith'
    );
    await user.click(screen.getByRole('button', { name: content.manual.submit }));

    // Verified-title with the deferred explanation: no live match was attempted.
    expect(await screen.findByText(content.manual.deferredNote)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: content.outcomes.continueToForm }));
    // Still a guest — no account was linked, so no draft saving.
    expect(onResolved).toHaveBeenCalledWith(
      expect.objectContaining({ accountLinked: false, canSaveDraft: false })
    );
  });

  /* ── RB-01 — mock identity only in an explicit demo build ──────────────── */

  it('RB-01: mock identity is chosen only when the app is explicitly on demo data', () => {
    // A deployment with real modules whose identity backend is not live.
    expect(
      identityProviderKind({
        identityLive: false,
        apiBaseUrl: 'https://experts.example/api',
        dataMode: 'api',
      })
    ).toBe('fail-closed');
    expect(
      identityProviderKind({
        identityLive: true,
        apiBaseUrl: 'https://experts.example/api',
        dataMode: 'api',
      })
    ).toBe('http');
    // Explicit demo: no backend at all, or `EXPERT_HUB_DATA_MODE=mock`.
    expect(identityProviderKind({ identityLive: false, apiBaseUrl: '', dataMode: 'api' })).toBe(
      'mock'
    );
    expect(
      identityProviderKind({
        identityLive: false,
        apiBaseUrl: 'https://experts.example/api',
        dataMode: 'mock',
      })
    ).toBe('mock');
  });

  it('RB-01: the fail-closed provider verifies nothing, and says why', async () => {
    const service = createFailClosedIdentityProvider();
    const verified = await service.verifyWithYaqeen({
      nationalId: ID_NO_MATCH,
      dateOfBirth: '1990-01-01',
    });
    expect(verified).toEqual({
      ok: false,
      error: { status: 503, message: IDENTITY_PROVIDER_NOT_CONFIGURED },
    });
  });

  it('RB-01: with no identity provider, the guest is told to sign in — never shown a result', async () => {
    setIdentityServiceForTesting(createFailClosedIdentityProvider());
    const { user } = renderAsGuest();
    await screen.findByRole('heading', { level: 2, name: content.heading });
    await verifyWithYaqeen(user, ID_NO_MATCH);

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText(content.unavailable.title)).toBeInTheDocument();
    expect(within(alert).getByRole('link', { name: content.guest.signInAction })).toHaveAttribute(
      'href',
      expertHubPaths.login
    );
    // No fabricated verification, no Yaqeen "mismatch", no way into the form.
    for (const text of [
      content.outcomes.noMatchTitle,
      content.outcomes.matchedTitle,
      content.outcomes.verifiedTitle,
      content.yaqeen.failedTitle,
    ]) {
      expect(screen.queryByText(text)).not.toBeInTheDocument();
    }
    expect(
      screen.queryByRole('button', { name: content.outcomes.continueToForm })
    ).not.toBeInTheDocument();
  });

  it('RB-01: the manual path fails closed the same way', async () => {
    setIdentityServiceForTesting(createFailClosedIdentityProvider());
    const { user } = renderAsGuest();
    await screen.findByRole('heading', { level: 2, name: content.heading });
    await user.click(screen.getByRole('radio', { name: content.idTypes['foreigner-gcc'] }));
    await user.type(
      screen.getByLabelText(content.manual.documentNumberLabel, { exact: false }),
      'P1234567'
    );
    await pickDob(user, content.manual.dobLabel);
    await user.type(
      screen.getByLabelText(content.manual.fullNameLabel, { exact: false }),
      'John Smith'
    );
    await user.click(screen.getByRole('button', { name: content.manual.submit }));
    expect(await screen.findByText(content.unavailable.title)).toBeInTheDocument();
    expect(screen.queryByText(content.manual.deferredNote)).not.toBeInTheDocument();
  });

  it('RB-01: in this explicit demo build (no API configured) the default service is still the mock', async () => {
    setIdentityServiceForTesting(null);
    const verified = await getIdentityService().verifyWithYaqeen({
      nationalId: ID_NO_MATCH,
      dateOfBirth: '1990-01-01',
    });
    expect(verified.ok).toBe(true);
  });

  it('states that verification is not eligibility (governing rule 3)', async () => {
    renderAsGuest();
    await screen.findByRole('heading', { level: 2, name: content.heading });
    expect(screen.getByText(content.verificationNote)).toBeInTheDocument();
  });

  it('has no automatically-detectable accessibility violations', async () => {
    const { container, user } = renderAsGuest();
    await screen.findByRole('heading', { level: 2, name: content.heading });
    await user.click(screen.getByRole('radio', { name: content.idTypes['citizen-resident'] }));
    await expectNoA11yViolations(container);
  });
});
