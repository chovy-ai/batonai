import { enUS, zhCN } from 'react-day-picker/locale';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { Calendar } from './calendar';

it.each([false, true])('honors showOutsideDays=%s in a selected range', (showOutsideDays) => {
  const container = document.createElement('div');
  container.innerHTML = renderToStaticMarkup(
    <Calendar
      mode="range"
      defaultMonth={new Date(2026, 11, 1)}
      selected={{ from: new Date(2026, 10, 19), to: new Date(2026, 11, 19) }}
      showOutsideDays={showOutsideDays}
    />,
  );

  const outsideDay = container.querySelector('[data-day="2026-11-30"]');
  const visibleDay = container.querySelector('[data-day="2026-12-01"]');
  expect(outsideDay?.classList.contains('invisible')).toBe(!showOutsideDays);
  expect(outsideDay?.textContent).toBe(showOutsideDays ? '30' : '');
  expect(visibleDay?.classList.contains('invisible')).toBe(false);
  expect(visibleDay?.getAttribute('aria-selected')).toBe('true');
});

it.each([undefined, 'single'] as const)(
  'includes the visible day number as a complete word in English names for mode=%s',
  (mode) => {
    const container = document.createElement('div');
    const props = { locale: enUS, defaultMonth: new Date(2026, 10, 1) };
    container.innerHTML = renderToStaticMarkup(
      mode ? <Calendar {...props} mode="single" /> : <Calendar {...props} />,
    );
    const cell = container.querySelector('[data-day="2026-11-01"]');
    const named = mode ? cell?.querySelector('button') : cell;
    expect(named?.textContent).toBe('1');
    expect(named?.getAttribute('aria-label')).toBe('Sunday, November 1, 2026');
  },
);

it('preserves localized and caller-provided calendar names', () => {
  const container = document.createElement('div');
  container.innerHTML = renderToStaticMarkup(
    <Calendar locale={zhCN} defaultMonth={new Date(2026, 10, 1)} />,
  );
  expect(container.querySelector('[data-day="2026-11-01"]')?.getAttribute('aria-label')).toContain(
    '2026年11月1日',
  );
  container.innerHTML = renderToStaticMarkup(
    <Calendar
      locale={enUS}
      defaultMonth={new Date(2026, 10, 1)}
      labels={{ labelGridcell: () => 'Custom day 1' }}
    />,
  );
  expect(container.querySelector('[data-day="2026-11-01"]')?.getAttribute('aria-label')).toBe(
    'Custom day 1',
  );
});

it('retains today and selected context with the numeric English day name', () => {
  const date = new Date(2026, 10, 1);
  const container = document.createElement('div');
  container.innerHTML = renderToStaticMarkup(
    <Calendar locale={enUS} mode="single" defaultMonth={date} today={date} selected={date} />,
  );
  expect(
    container.querySelector('[data-day="2026-11-01"] button')?.getAttribute('aria-label'),
  ).toBe('Today, Sunday, November 1, 2026, selected');
});
