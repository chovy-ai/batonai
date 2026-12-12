import { expect, it } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { ExecutionHistogram } from './execution-histogram';

it('exposes the metric name and accepts empty telemetry without fabricating samples', async () => {
  const { container, rerender } = await renderUi(
    <TooltipProvider>
      <ExecutionHistogram label="Tokens per step" samples={[]} />
    </TooltipProvider>,
  );
  expect(container.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe(
    'Tokens per step',
  );
  expect(container.querySelectorAll('[data-slot="execution-histogram"] > span')).toHaveLength(0);
  await rerender(
    <TooltipProvider>
      <ExecutionHistogram
        label="Tokens per step"
        samples={[{ id: 'step-1', value: 0, label: '0 tokens' }]}
      />
    </TooltipProvider>,
  );
  expect(container.querySelector('[role="img"]')).not.toBeNull();
});
