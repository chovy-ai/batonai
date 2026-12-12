import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RunStatus, type RunStatusValue } from './run-status';

const cases: readonly [RunStatusValue, string, boolean][] = [
  ['queued', '排队中', false],
  ['running', '运行中', true],
  ['pending', '等待你处理', false],
  ['completed', '已完成', false],
  ['failed', '失败', false],
  ['interrupted', '已停止', false],
];

describe('RunStatus', () => {
  it.each(cases)('renders %s as %s with spinner=%s', (status, expectedLabel, expectedSpinner) => {
    const container = document.createElement('div');
    container.innerHTML = renderToStaticMarkup(<RunStatus status={status} />);

    const root = container.querySelector('[data-slot="run-status"]');
    expect(root?.getAttribute('data-status')).toBe(status);
    expect(root?.textContent).toBe(expectedLabel);
    expect(Boolean(root?.querySelector('[data-slot="spinner"]'))).toBe(expectedSpinner);
  });

  it('shows a surface-specific label without changing the status', () => {
    const container = document.createElement('div');
    container.innerHTML = renderToStaticMarkup(<RunStatus status="pending" label="等你确认" />);

    const root = container.querySelector('[data-slot="run-status"]');
    expect(root?.getAttribute('data-status')).toBe('pending');
    expect(root?.textContent).toBe('等你确认');
  });
});
