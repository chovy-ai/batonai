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
