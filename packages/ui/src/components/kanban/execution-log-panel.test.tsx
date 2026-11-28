import { expect, it, vi } from 'vitest';
import { clickButton, renderUi } from '../../test-support/render-ui';
import { ExecutionLogEntry } from './execution-log-entry';
import { ExecutionLogPanel } from './execution-log-panel';

it('collapses supplied usage details and keeps absent usage out of the panel', async () => {
  const { container } = await renderUi(
    <ExecutionLogPanel
      title="Execution log"
      activeCount={1}
      active={<span>Current run</span>}
      totals={[{ label: 'Tokens', value: '48k' }]}
    >
      <span>Older run</span>
    </ExecutionLogPanel>,
  );
  expect(container.textContent).toContain('48k');
  await clickButton('Execution log1', container);
  expect(container.textContent).not.toContain('48k');
  expect(container.textContent).not.toContain('Older run');
  expect(container.querySelector('[aria-expanded="false"]')).not.toBeNull();
});

it('selects an execution without inventing usage statistics', async () => {
  const select = vi.fn();
  const { container } = await renderUi(
    <ExecutionLogPanel title="Execution log">
      <ExecutionLogEntry icon={<span />} title="Comment trigger" meta="Run #3" onSelect={select} />
    </ExecutionLogPanel>,
  );
  await clickButton('Comment triggerRun #3', container);
  expect(select).toHaveBeenCalledOnce();
  expect(container.querySelector('dl')).toBeNull();
});
