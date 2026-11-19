import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { type RunState, RunStatus } from './run-status';

const cases: readonly [RunState, string, boolean][] = [
  ['queued', '排队中', false],
  ['running', '运行中', true],
  ['waiting', '等待你处理', false],
  ['completed', '已完成', false],
  ['failed', '失败', false],
  ['stopped', '已停止', false],
];

describe('RunStatus', () => {
  it.each(cases)('renders %s as %s with spinner=%s', (state, expectedLabel, expectedSpinner) => {
    const container = document.createElement('div');
    container.innerHTML = renderToStaticMarkup(<RunStatus state={state} />);

    const root = container.querySelector('[data-slot="run-status"]');
    expect(root?.getAttribute('data-state')).toBe(state);
    expect(root?.textContent).toBe(expectedLabel);
    expect(Boolean(root?.querySelector('[data-slot="spinner"]'))).toBe(expectedSpinner);
  });
});
