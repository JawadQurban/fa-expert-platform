import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders, screen, within, expectNoA11yViolations } from '@/test/test-utils';
import { DatePicker } from './DatePicker';

const HERE = dirname(fileURLToPath(import.meta.url));

describe('DatePicker', () => {
  beforeEach(() => {
    vi.setSystemTime(new Date(2026, 6, 8)); // 2026-07-08, a Wednesday
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows a placeholder when no value is selected', () => {
    renderWithProviders(<DatePicker label="تاريخ الميلاد" placeholder="اختر تاريخًا" />, {
      locale: 'en',
    });
    expect(screen.getByRole('button', { name: /تاريخ الميلاد/ })).toHaveTextContent('اختر تاريخًا');
  });

  it('opens a labelled dialog with a calendar grid on click', async () => {
    const { user } = renderWithProviders(<DatePicker label="تاريخ الميلاد" />, { locale: 'en' });
    await user.click(screen.getByRole('button', { name: /تاريخ الميلاد/ }));
    expect(screen.getByRole('dialog', { name: 'تاريخ الميلاد' })).toBeInTheDocument();
    expect(screen.getByRole('grid')).toBeInTheDocument();
  });

  it('marks today\'s cell with aria-current="date"', async () => {
    const { user } = renderWithProviders(<DatePicker label="تاريخ الميلاد" todayLabel="اليوم" />, {
      locale: 'en',
    });
    await user.click(screen.getByRole('button', { name: /تاريخ الميلاد/ }));
    const todayCell = screen.getByRole('button', { name: /^اليوم/ });
    expect(todayCell).toHaveAttribute('aria-current', 'date');
  });

  it('selects a date on click, closes the popover, and restores trigger focus', async () => {
    const onChange = vi.fn();
    const { user } = renderWithProviders(<DatePicker label="تاريخ الميلاد" onChange={onChange} />, {
      locale: 'en',
    });
    const trigger = screen.getByRole('button', { name: /تاريخ الميلاد/ });
    await user.click(trigger);
    await user.click(screen.getByRole('button', { name: /July 15, 2026/ }));
    expect(onChange).toHaveBeenCalledWith(new Date(2026, 6, 15));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('closes on Escape', async () => {
    const { user } = renderWithProviders(<DatePicker label="تاريخ الميلاد" />, { locale: 'en' });
    await user.click(screen.getByRole('button', { name: /تاريخ الميلاد/ }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('navigates to the next/previous month with PageDown/PageUp', async () => {
    const { user } = renderWithProviders(
      <DatePicker label="تاريخ الميلاد" value={new Date(2026, 6, 8)} />,
      {
        locale: 'en',
      }
    );
    await user.click(screen.getByRole('button', { name: /تاريخ الميلاد/ }));
    expect(screen.getByText('July 2026')).toBeInTheDocument();

    await user.keyboard('{PageDown}');
    expect(screen.getByText('August 2026')).toBeInTheDocument();

    await user.keyboard('{PageUp}');
    await user.keyboard('{PageUp}');
    expect(screen.getByText('June 2026')).toBeInTheDocument();
  });

  it('moves focus by day with ArrowRight in LTR', async () => {
    const { user } = renderWithProviders(
      <DatePicker label="تاريخ الميلاد" value={new Date(2026, 6, 8)} />,
      {
        locale: 'en',
      }
    );
    await user.click(screen.getByRole('button', { name: /تاريخ الميلاد/ }));
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toHaveAccessibleName(/July 9, 2026/);
  });

  it('is RTL-aware: ArrowLeft moves to the next day under RTL', async () => {
    const { user } = renderWithProviders(
      <DatePicker label="تاريخ الميلاد" value={new Date(2026, 6, 8)} />,
      {
        locale: 'ar',
      }
    );
    await user.click(screen.getByRole('button', { name: /تاريخ الميلاد/ }));
    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toHaveAccessibleName(/July 9, 2026/);
  });

  describe('month navigation buttons', () => {
    // The labelled direction is the behaviour, in both directions: «الشهر
    // التالي» once went back a month under RTL, because the handler mirrored
    // the step as well as the layout already mirrors the button's position.
    for (const locale of ['en', 'ar'] as const) {
      it(`"Next month" goes forward and "Previous month" goes back (${locale === 'ar' ? 'RTL' : 'LTR'})`, async () => {
        const { user } = renderWithProviders(
          <DatePicker label="تاريخ الميلاد" value={new Date(2026, 6, 8)} calendar="gregorian" />,
          { locale }
        );
        await user.click(screen.getByRole('button', { name: /تاريخ الميلاد/ }));
        expect(screen.getByRole('grid')).toHaveAccessibleName('July 2026');

        await user.click(screen.getByRole('button', { name: 'Next month' }));
        expect(screen.getByRole('grid')).toHaveAccessibleName('August 2026');

        await user.click(screen.getByRole('button', { name: 'Previous month' }));
        await user.click(screen.getByRole('button', { name: 'Previous month' }));
        expect(screen.getByRole('grid')).toHaveAccessibleName('June 2026');
      });
    }
  });

  it('resyncs the visible month and focused day when value changes externally', async () => {
    const { user, rerender } = renderWithProviders(
      <DatePicker label="تاريخ الميلاد" value={new Date(2026, 6, 8)} />,
      { locale: 'en' }
    );
    await user.click(screen.getByRole('button', { name: /تاريخ الميلاد/ }));
    expect(screen.getByText('July 2026')).toBeInTheDocument();
    await user.keyboard('{Escape}');

    rerender(<DatePicker label="تاريخ الميلاد" value={new Date(2026, 9, 20)} />);
    await user.click(screen.getByRole('button', { name: /تاريخ الميلاد/ }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('October 2026')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /October 20, 2026/ })).toHaveFocus();
  });

  it('renders the popover as a document.body portal, not nested inside its own container', async () => {
    const { container, user } = renderWithProviders(<DatePicker label="تاريخ الميلاد" />, {
      locale: 'en',
    });
    await user.click(screen.getByRole('button', { name: /تاريخ الميلاد/ }));
    const dialog = screen.getByRole('dialog');
    expect(container.contains(dialog)).toBe(false);
    expect(document.body.contains(dialog)).toBe(true);
  });

  it('closes when clicking outside, including outside the portaled popover', async () => {
    const { user } = renderWithProviders(<DatePicker label="تاريخ الميلاد" />, { locale: 'en' });
    await user.click(screen.getByRole('button', { name: /تاريخ الميلاد/ }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.click(document.body);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('does not close when clicking inside the portaled popover', async () => {
    const { user } = renderWithProviders(
      <DatePicker label="تاريخ الميلاد" value={new Date(2026, 6, 8)} />,
      { locale: 'en' }
    );
    await user.click(screen.getByRole('button', { name: /تاريخ الميلاد/ }));
    await user.click(screen.getByText('July 2026'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('has no accessibility violations', async () => {
    // The whole page is checked (the calendar is portaled to <body>), so the
    // field sits in a landmark as it does on every screen; the label above
    // the field is page text, which axe's `region` rule wants in one.
    const { baseElement, user } = renderWithProviders(
      <main>
        <DatePicker label="تاريخ الميلاد" />
      </main>,
      { locale: 'en' }
    );
    await user.click(screen.getByRole('button', { name: /تاريخ الميلاد/ }));
    await expectNoA11yViolations(baseElement);
  });

  it('renders helper text and a required indicator', () => {
    renderWithProviders(<DatePicker label="تاريخ الميلاد" helperText="نص مساعد" requiredField />, {
      locale: 'en',
    });
    expect(screen.getByText('نص مساعد')).toBeInTheDocument();
    expect(screen.getByText('*')).toBeInTheDocument();
  });

  it('marks the trigger invalid and announces the error as an alert', () => {
    renderWithProviders(<DatePicker label="تاريخ الميلاد" errorText="حقل مطلوب" />, {
      locale: 'en',
    });
    expect(screen.getByRole('alert')).toHaveTextContent('حقل مطلوب');
    expect(screen.getByRole('button', { name: /تاريخ الميلاد/ })).toHaveAttribute(
      'data-invalid',
      'true'
    );
  });

  describe('Hijri calendar', () => {
    it('shows Hijri month/year and day formatting when calendar="hijri"', async () => {
      const { user } = renderWithProviders(
        <DatePicker label="تاريخ الميلاد" value={new Date(2024, 0, 1)} calendar="hijri" />,
        { locale: 'en' }
      );
      await user.click(screen.getByRole('button', { name: /تاريخ الميلاد/ }));
      // 2024-01-01 CE = 19 Jumada II 1445 AH (live-verified in hijriCalendar.test.ts).
      expect(screen.getByRole('grid')).toHaveAttribute(
        'aria-label',
        expect.stringContaining('1445')
      );
    });

    it('BUG-077: defaults to the Gregorian calendar for an Arabic locale', async () => {
      const { user } = renderWithProviders(
        <DatePicker label="تاريخ الميلاد" value={new Date(2024, 0, 1)} locale="ar" />,
        { locale: 'ar' }
      );
      expect(screen.getByRole('button', { name: /تاريخ الميلاد/ }).textContent).not.toMatch(
        /هـ|1445|١٤٤٥/
      );
      await user.click(screen.getByRole('button', { name: /تاريخ الميلاد/ }));
      const name = screen.getByRole('grid').getAttribute('aria-label') ?? '';
      expect(name).toMatch(/يناير/);
      expect(name).toMatch(/2024|٢٠٢٤/);
      expect(name).not.toMatch(/1445|١٤٤٥/);
    });

    it('auto-detects Hijri for an Arabic-family locale and Gregorian otherwise', async () => {
      const { user, rerender } = renderWithProviders(
        <DatePicker
          label="تاريخ الميلاد"
          value={new Date(2024, 0, 1)}
          locale="ar"
          calendar="auto"
        />,
        { locale: 'ar' }
      );
      await user.click(screen.getByRole('button', { name: /تاريخ الميلاد/ }));
      expect(screen.getByRole('grid')).toHaveAttribute(
        'aria-label',
        expect.stringContaining('1445')
      );
      await user.keyboard('{Escape}');

      rerender(
        <DatePicker
          label="تاريخ الميلاد"
          value={new Date(2024, 0, 1)}
          locale="en"
          calendar="auto"
        />
      );
      await user.click(screen.getByRole('button', { name: /تاريخ الميلاد/ }));
      expect(screen.getByText('January 2024')).toBeInTheDocument();
    });
  });

  describe('range mode', () => {
    it('renders separate start/end triggers', () => {
      renderWithProviders(
        <DatePicker label="المدة" range rangeStartLabel="من" rangeEndLabel="إلى" />,
        { locale: 'en' }
      );
      expect(screen.getByRole('button', { name: /من/ })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /إلى/ })).toBeInTheDocument();
    });

    it('renders two calendars side by side when open', async () => {
      const { user } = renderWithProviders(
        <DatePicker label="المدة" range rangeStartLabel="من" rangeEndLabel="إلى" />,
        { locale: 'en' }
      );
      await user.click(screen.getByRole('button', { name: /من/ }));
      expect(screen.getAllByRole('grid')).toHaveLength(2);
    });

    it('builds a range across two clicks and reports it via onRangeChange', async () => {
      const onRangeChange = vi.fn();
      const { user } = renderWithProviders(
        <DatePicker
          label="المدة"
          range
          rangeStartLabel="من"
          rangeEndLabel="إلى"
          value={new Date(2026, 6, 8)}
          onRangeChange={onRangeChange}
        />,
        { locale: 'en' }
      );
      await user.click(screen.getByRole('button', { name: /من/ }));
      await user.click(screen.getByRole('button', { name: /July 5, 2026/ }));
      expect(onRangeChange).toHaveBeenLastCalledWith([new Date(2026, 6, 5), null]);

      await user.click(screen.getByRole('button', { name: /July 20, 2026/ }));
      expect(onRangeChange).toHaveBeenLastCalledWith([new Date(2026, 6, 5), new Date(2026, 6, 20)]);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('closes the popover once a full range is selected', async () => {
      const { user } = renderWithProviders(
        <DatePicker
          label="المدة"
          range
          rangeStartLabel="من"
          rangeEndLabel="إلى"
          rangeValue={[new Date(2026, 6, 5), null]}
        />,
        { locale: 'en' }
      );
      await user.click(screen.getByRole('button', { name: /من/ }));
      await user.click(screen.getByRole('button', { name: /July 10, 2026/ }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('quick options', () => {
    it('renders quick option presets only in range mode', async () => {
      const { user } = renderWithProviders(
        <DatePicker label="المدة" range quickOptions rangeStartLabel="من" rangeEndLabel="إلى" />,
        { locale: 'en' }
      );
      await user.click(screen.getByRole('button', { name: /من/ }));
      expect(screen.getByRole('button', { name: 'Today' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Last 7 days' })).toBeInTheDocument();
    });

    it('applies a quick option and closes the popover', async () => {
      const onRangeChange = vi.fn();
      const { user } = renderWithProviders(
        <DatePicker
          label="المدة"
          range
          quickOptions
          rangeStartLabel="من"
          rangeEndLabel="إلى"
          onRangeChange={onRangeChange}
        />,
        { locale: 'en' }
      );
      await user.click(screen.getByRole('button', { name: /من/ }));
      await user.click(screen.getByRole('button', { name: 'Today' }));
      expect(onRangeChange).toHaveBeenCalled();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('year dropdown', () => {
    it('opens a year listbox and jumps to the selected year', async () => {
      const { user } = renderWithProviders(
        <DatePicker label="تاريخ الميلاد" value={new Date(2026, 6, 8)} />,
        { locale: 'en' }
      );
      await user.click(screen.getByRole('button', { name: /تاريخ الميلاد/ }));
      expect(screen.getByText('July 2026')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /Select year: 2026/ }));
      expect(screen.getByRole('listbox')).toBeInTheDocument();
      await user.click(screen.getByRole('option', { name: '2020' }));
      expect(screen.getByText('July 2020')).toBeInTheDocument();
    });

    // BUG-063 — the list opened scrolled to its first year (1926), over the
    // calendar, with the day cells painting through it.
    it('BUG-063: opens on the selected year, focused, not on the first year of the list', async () => {
      const { user } = renderWithProviders(
        <DatePicker label="تاريخ الميلاد" value={new Date(2018, 2, 4)} />,
        { locale: 'ar' }
      );
      await user.click(screen.getByRole('button', { name: /تاريخ الميلاد/ }));
      await user.click(screen.getByRole('button', { name: /Select year: 2018/ }));
      const selected = screen.getByRole('option', { name: '2018' });
      expect(selected).toHaveAttribute('aria-selected', 'true');
      expect(selected).toHaveFocus();
    });

    it('BUG-063: opens on the current year when no date is selected', async () => {
      const { user } = renderWithProviders(<DatePicker label="تاريخ الميلاد" />, {
        locale: 'en',
      });
      await user.click(screen.getByRole('button', { name: /تاريخ الميلاد/ }));
      await user.click(screen.getByRole('button', { name: /Select year: 2026/ }));
      expect(screen.getByRole('option', { name: '2026' })).toHaveFocus();
    });

    it('BUG-063: the year range is anchored on today, so it does not drift with the visible year', async () => {
      const { user } = renderWithProviders(
        <DatePicker label="تاريخ الميلاد" value={new Date(2026, 6, 8)} />,
        { locale: 'en' }
      );
      await user.click(screen.getByRole('button', { name: /تاريخ الميلاد/ }));
      await user.click(screen.getByRole('button', { name: /Select year: 2026/ }));
      await user.click(screen.getByRole('option', { name: '1926' }));
      await user.click(screen.getByRole('button', { name: /Select year: 1926/ }));
      const years = screen.getAllByRole('option').map((option) => Number(option.textContent));
      expect(years[0]).toBe(1926);
      expect(years.at(-1)).toBe(2036);
    });

    it('BUG-063: minDate/maxDate bound the year list', async () => {
      const { user } = renderWithProviders(
        <DatePicker
          label="تاريخ الحصول على المؤهل"
          minDate={new Date(1990, 0, 1)}
          maxDate={new Date(2026, 6, 8)}
        />,
        { locale: 'en' }
      );
      await user.click(screen.getByRole('button', { name: /تاريخ الحصول على المؤهل/ }));
      await user.click(screen.getByRole('button', { name: /Select year: 2026/ }));
      const years = screen.getAllByRole('option').map((option) => Number(option.textContent));
      expect(years[0]).toBe(1990);
      expect(years.at(-1)).toBe(2026);
    });

    it('a day outside minDate/maxDate is disabled and cannot be picked, by click or key', async () => {
      const onChange = vi.fn();
      const { user } = renderWithProviders(
        <main>
          <DatePicker
            label="Date obtained"
            value={new Date(2026, 6, 8)}
            maxDate={new Date(2026, 6, 8)}
            onChange={onChange}
          />
        </main>,
        { locale: 'en' }
      );
      await user.click(screen.getByRole('button', { name: /Date obtained/ }));
      const dialog = within(screen.getByRole('dialog'));
      const tomorrow = dialog.getByRole('button', { name: /July 9, 2026/ });
      expect(tomorrow).toHaveAttribute('aria-disabled', 'true');
      await user.click(tomorrow);
      expect(onChange).not.toHaveBeenCalled();

      // The arrow still crosses into it — it is only not selectable.
      const today = dialog.getByRole('button', { name: /July 8, 2026/ });
      expect(today).not.toHaveAttribute('aria-disabled');
      today.focus();
      await user.keyboard('{ArrowRight}');
      expect(tomorrow).toHaveFocus();
      await user.keyboard('{Enter}');
      expect(onChange).not.toHaveBeenCalled();
      await expectNoA11yViolations(document.body);
    });

    it('BUG-063: the year list stays a listbox of real options in a Hijri calendar too', async () => {
      const { user } = renderWithProviders(
        <DatePicker label="تاريخ الميلاد" value={new Date(2024, 0, 1)} calendar="hijri" />,
        { locale: 'en' }
      );
      await user.click(screen.getByRole('button', { name: /تاريخ الميلاد/ }));
      await user.click(screen.getByRole('button', { name: /Select year: 1445/ }));
      expect(screen.getByRole('option', { name: '1445' })).toHaveFocus();
    });

    it('BUG-063: the day grid is its own stacking context, so no day paints over the year list', () => {
      // jsdom does not paint; this guards the CSS rule. The day buttons carry
      // `z-index: 1` (above the range band) and come after the year menu in
      // the DOM, so without the grid's own stacking context they painted
      // through the menu at the same z-index.
      const css = readFileSync(join(HERE, 'DatePicker.module.css'), 'utf8');
      expect(css).toMatch(/\.grid\s*\{[^}]*isolation:\s*isolate;/);
    });
  });
});

describe('the closed field: label above, value inside (screenshot 2026-12-06)', () => {
  it('puts the label above the 40px field, not inside it, and keeps it in the button name', () => {
    renderWithProviders(
      <DatePicker label="تاريخ الحصول على المؤهل" requiredField value={new Date(2023, 10, 2)} />,
      { locale: 'ar' }
    );
    const trigger = screen.getByRole('button', { name: /تاريخ الحصول على المؤهل/ });
    // The label is a sibling of the field, so it never shares its 40px box.
    expect(trigger).not.toHaveTextContent('تاريخ الحصول على المؤهل');
    const label = screen.getByText('تاريخ الحصول على المؤهل').closest('label');
    expect(label).toHaveAttribute('for', trigger.id);
    expect(label?.nextElementSibling).toBe(trigger);
  });

  it('fills its column instead of a 12rem inline box', () => {
    const css = readFileSync(join(HERE, 'DatePicker.module.css'), 'utf8');
    expect(css).toMatch(/\.datePicker\s*\{[^}]*inline-size:\s*100%;/);
    expect(css).not.toMatch(/\.trigger\s*\{[^}]*min-inline-size:\s*12rem/);
  });
});

describe('the calendar stays on screen (mobile)', () => {
  const VIEWPORT_WIDTH = 360;
  let widthSpy: ReturnType<typeof vi.spyOn>;
  let heightSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(VIEWPORT_WIDTH);
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(640);
    widthSpy = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(320);
    heightSpy = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(380);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function placeTrigger(trigger: HTMLElement, left: number, right: number, top: number) {
    vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue({
      left,
      right,
      width: right - left,
      top,
      bottom: top + 40,
      height: 40,
      x: left,
      y: top,
      toJSON: () => ({}),
    });
  }

  it('in RTL, anchors to the field’s right edge and never runs off the left of the screen', async () => {
    const { user } = renderWithProviders(<DatePicker label="تاريخ الحصول" />, { locale: 'ar' });
    const trigger = screen.getByRole('button', { name: /تاريخ الحصول/ });
    // A narrow field near the left of a phone screen.
    placeTrigger(trigger, 16, 176, 100);
    await user.click(trigger);
    const dialog = screen.getByRole('dialog');
    const left = parseFloat(dialog.style.left);
    expect(left).toBeGreaterThanOrEqual(4);
    expect(left + 320).toBeLessThanOrEqual(VIEWPORT_WIDTH - 4);
    expect(parseFloat(dialog.style.top)).toBe(144);
  });

  it('opens upward when it does not fit below and there is more room above', async () => {
    const { user } = renderWithProviders(<DatePicker label="Date" />, { locale: 'en' });
    const trigger = screen.getByRole('button', { name: /Date/ });
    placeTrigger(trigger, 20, 300, 560);
    await user.click(trigger);
    const dialog = screen.getByRole('dialog');
    expect(parseFloat(dialog.style.top)).toBe(560 - 4 - 380);
    expect(parseFloat(dialog.style.left)).toBe(20);
    expect(widthSpy).toHaveBeenCalled();
    expect(heightSpy).toHaveBeenCalled();
  });

  it('a calendar taller than the room on either side still ends on screen', async () => {
    heightSpy.mockReturnValue(600);
    const { user } = renderWithProviders(<DatePicker label="Date" />, { locale: 'en' });
    const trigger = screen.getByRole('button', { name: /Date/ });
    placeTrigger(trigger, 20, 300, 100);
    await user.click(trigger);
    const top = parseFloat(screen.getByRole('dialog').style.top);
    expect(top + 600).toBeLessThanOrEqual(640 - 4);
    expect(top).toBeGreaterThanOrEqual(4);
  });
});
