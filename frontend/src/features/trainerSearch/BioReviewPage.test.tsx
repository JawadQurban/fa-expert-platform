import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  clearExpertHubSession,
  expectNoA11yViolations,
  renderExpertHubAt,
  screen,
  seedExpertHubSession,
  userEvent,
  within,
} from '../../test/renderExpertHub';
import { expertHubPaths } from '../../app/router/paths';
import { setTrainerSearchServiceForTesting } from './trainerSearchService';
import type { TrainerSearchService } from './trainerSearchService';
import { createMockTrainerSearchProvider } from './mockTrainerSearchProvider';
import { getBioReviewContent } from './bioReview.content';

const content = getBioReviewContent('ar');

async function renderReview(service: TrainerSearchService) {
  setTrainerSearchServiceForTesting(service);
  seedExpertHubSession(['internal']);
  const result = renderExpertHubAt(expertHubPaths.internalTrainerBios);
  await screen.findByRole('heading', { level: 3, name: 'نورة القحطاني' });
  return result;
}

describe('P-331 — staff review of short bios', () => {
  beforeEach(() => clearExpertHubSession());
  afterEach(() => setTrainerSearchServiceForTesting(null));

  it('approves the text exactly as shown, and the queue empties', async () => {
    const { container } = await renderReview(createMockTrainerSearchProvider({ latencyMs: 0 }));
    expect(screen.getByText(content.sourceAi)).toBeInTheDocument();
    await expectNoA11yViolations(container);

    await userEvent.click(screen.getByRole('button', { name: content.approve }));
    expect(await screen.findByText(content.approved('نورة القحطاني'))).toBeInTheDocument();
    expect(screen.getByText(content.empty.title)).toBeInTheDocument();
  });

  it('will not return a bio without saying why — asked in a dialog that names the trainer (P-395)', async () => {
    await renderReview(createMockTrainerSearchProvider({ latencyMs: 0 }));

    await userEvent.click(screen.getByRole('button', { name: content.returnAction }));
    const dialog = await screen.findByRole('dialog', { name: content.returnAction });
    // The trainer chip: whose bio, and where its text came from.
    expect(within(dialog).getByText('نورة القحطاني')).toBeInTheDocument();
    expect(within(dialog).getByText(content.sourceAi)).toBeInTheDocument();
    await expectNoA11yViolations(dialog);

    await userEvent.click(within(dialog).getByRole('button', { name: content.confirmReturn }));
    expect(within(dialog).getByText(content.noteRequired)).toBeInTheDocument();

    await userEvent.type(
      within(dialog).getByRole('textbox', { name: new RegExp(content.noteLabel) }),
      'يرجى ذكر المؤهل.'
    );
    await userEvent.click(within(dialog).getByRole('button', { name: content.confirmReturn }));
    const outcome = await screen.findByText(content.returned('نورة القحطاني'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // The row is gone with its buttons; focus lands on the outcome.
    expect(outcome.closest('[role="status"]')).toHaveFocus();
  });

  it('cancelling the return dialog sends nothing and hands focus back', async () => {
    await renderReview(createMockTrainerSearchProvider({ latencyMs: 0 }));
    const trigger = screen.getByRole('button', { name: content.returnAction });
    await userEvent.click(trigger);
    const dialog = await screen.findByRole('dialog', { name: content.returnAction });
    await userEvent.click(within(dialog).getAllByRole('button', { name: content.cancel })[1]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(screen.getByRole('heading', { level: 3, name: 'نورة القحطاني' })).toBeInTheDocument();
  });

  it('refuses a decision on a bio the trainer edited since, and reloads it', async () => {
    const mock = createMockTrainerSearchProvider({ latencyMs: 0 });
    await renderReview({
      ...mock,
      decideBio: () =>
        Promise.resolve({ ok: false, error: { status: 409, message: 'Already changed.' } }),
    });

    await userEvent.click(screen.getByRole('button', { name: content.approve }));
    expect(await screen.findByText(content.conflict)).toBeInTheDocument();
    // Reloaded, still waiting — nothing was approved.
    expect(
      await screen.findByRole('heading', { level: 3, name: 'نورة القحطاني' })
    ).toBeInTheDocument();
  });
});
