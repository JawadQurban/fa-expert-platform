import { screen, within } from '../../test/renderExpertHub';

type User = {
  click: (element: Element) => Promise<void>;
  type: (element: Element, text: string) => Promise<void>;
};

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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
    await user.click(
      within(picker).getByRole('button', {
        name: new Intl.DateTimeFormat('ar', { dateStyle: 'full' }).format(day),
      })
    );
  }
  await user.type(
    within(scope).getByLabelText(new RegExp(escapeRegex(`${labels.slot} — ${labels.time}`))),
    time
  );
  const month = String(day.getMonth() + 1).padStart(2, '0');
  const date = String(day.getDate()).padStart(2, '0');
  return `${day.getFullYear()}-${month}-${date}T${time}`;
}
