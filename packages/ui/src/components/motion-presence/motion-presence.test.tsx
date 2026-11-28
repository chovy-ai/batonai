import { act } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { MotionPresence } from './motion-presence';

afterEach(() => vi.useRealTimers());

it('retains the previous content inert during exit and cancels removal when reopened', async () => {
  vi.useFakeTimers();
  const { container, rerender } = await renderUi(
    <MotionPresence open kind="peek">
      <button type="button">First task</button>
    </MotionPresence>,
  );
  await rerender(
    <MotionPresence open={false} kind="peek">
      {null}
    </MotionPresence>,
  );
  expect(container.textContent).toBe('First task');
  expect(container.firstElementChild?.hasAttribute('inert')).toBe(true);
  await act(async () => vi.advanceTimersByTime(100));
  await rerender(
    <MotionPresence open kind="peek">
      <button type="button">Next task</button>
    </MotionPresence>,
  );
  await act(async () => vi.advanceTimersByTime(100));
  expect(container.textContent).toBe('Next task');
  expect(container.firstElementChild?.hasAttribute('inert')).toBe(false);
  await rerender(
    <MotionPresence open={false} kind="peek">
      {null}
    </MotionPresence>,
  );
  await act(async () => vi.advanceTimersByTime(150));
  expect(container.firstElementChild).toBeNull();
});

it('does not retain hidden content when reduced motion is requested', async () => {
  const original = window.matchMedia;
  const mock = vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    ...original.call(window, query),
    matches: true,
  }));
  try {
    const { container, rerender } = await renderUi(
      <MotionPresence open kind="selection">
        <button type="button">Selected</button>
      </MotionPresence>,
    );
    await rerender(
      <MotionPresence open={false} kind="selection">
        {null}
      </MotionPresence>,
    );
    expect(container.firstElementChild).toBeNull();
  } finally {
    mock.mockRestore();
  }
});

it('removes an exiting panel when reduced motion is enabled during the exit', async () => {
  vi.useFakeTimers();
  const media = Object.assign(new EventTarget(), {
    matches: false,
    media: '(prefers-reduced-motion: reduce)',
    onchange: null,
    addListener() {},
    removeListener() {},
  });
  const mock = vi.spyOn(window, 'matchMedia').mockReturnValue(media);
  try {
    const { container, rerender } = await renderUi(
      <MotionPresence open kind="peek">
        <button type="button">Task</button>
      </MotionPresence>,
    );
    await rerender(
      <MotionPresence open={false} kind="peek">
        {null}
      </MotionPresence>,
    );
    expect(container.firstElementChild?.getAttribute('data-state')).toBe('closed');
    await act(async () => {
      media.matches = true;
      media.dispatchEvent(new Event('change'));
    });
    expect(container.firstElementChild).toBeNull();
    await rerender(
      <MotionPresence open kind="peek">
        <button type="button">Next task</button>
      </MotionPresence>,
    );
    await act(async () => vi.runAllTimers());
    expect(container.textContent).toBe('Next task');
  } finally {
    mock.mockRestore();
  }
});
