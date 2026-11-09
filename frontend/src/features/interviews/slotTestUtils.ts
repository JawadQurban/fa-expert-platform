import { screen, within } from '../../test/renderExpertHub';

type User = {
  click: (element: Element) => Promise<void>;
  type: (element: Element, text: string) => Promise<void>;
};

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * The day cell of the visible month in an open DS DatePicker, by its day
 * number — never a day of the neighbouring months.
 */
export function dayButton(picker: HTMLElement, dayOfMonth: number): HTMLElement {
  const cell = within(within(picker).getByRole('grid'))
    .getAllByRole('button')
    .find(
      (button) => !button.hasAttribute('data-outside') && Number(button.textContent) === dayOfMonth
    );
  if (cell == null) {
    throw new Error(`No day ${String(dayOfMonth)} in the visible month`);
  }
  return cell;
}

/**
 * P-395 — a proposed slot is the DS DatePicker's day plus a time field. Picks
 * a day safely in the future (the 15th of this month next year, through the
 * year menu — in RTL the DS month arrows act opposite to their names) — or today, for the
 * BUG-056 "too soon" cases — types the time, and returns the local wall-clock
 * value the field now holds (`YYYY-MM-DDTHH:mm`, as the old input produced).
 */
export async function fillSlot(
  user: User,
  scope: HTMLElement,
  labels: { readonly slot: string; readonly date: string; readonly time: string },
  { time = '09:00', today = false }: { readonly time?: string; readonly today?: boolean } = {}
): Promise<string> {
  const dateLabel = `${labels.slot} — ${labels.date}`;
  await user.click(
    within(scope).getByRole('button', { name: new RegExp(`^${escapeRegex(dateLabel)}`) })
  );
  const picker = await screen.findByRole('dialog', { name: dateLabel });
  const now = new Date();
  const day = today ? now : new Date(now.getFullYear() + 1, now.getMonth(), 15);
  if (today) {
    await user.click(within(picker).getByRole('button', { name: /^اليوم/ }));
  } else {
    await user.click(within(picker).getByRole('button', { name: /^اختر السنة/ }));
    await user.click(within(picker).getByRole('option', { name: String(day.getFullYear()) }));
    await user.click(dayButton(picker, day.getDate()));
  }
  await user.type(
    within(scope).getByLabelText(new RegExp(escapeRegex(`${labels.slot} — ${labels.time}`))),
    time
  );
  const month = String(day.getMonth() + 1).padStart(2, '0');
  const date = String(day.getDate()).padStart(2, '0');
  return `${day.getFullYear()}-${month}-${date}T${time}`;
}
