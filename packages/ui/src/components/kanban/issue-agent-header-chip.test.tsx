import { expect, it, vi } from 'vitest';
import { clickButton, renderUi } from '../../test-support/render-ui';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { IssueAgentHeaderChip } from './issue-agent-header-chip';

it('stops only on explicit activation and blocks duplicate activation while busy', async () => {
  const stop = vi.fn();
  const props = {
    icon: <span>Agent</span>,
    label: 'Claude Code is working',
    stopLabel: 'Stop',
    onStop: stop,
  };
  const { container, rerender } = await renderUi(
    <TooltipProvider>
      <IssueAgentHeaderChip {...props} />
    </TooltipProvider>,
  );
  expect(stop).not.toHaveBeenCalled();
  await clickButton('Claude Code is working · Stop', container);
  expect(stop).toHaveBeenCalledOnce();
  await rerender(
    <TooltipProvider>
      <IssueAgentHeaderChip {...props} busy />
    </TooltipProvider>,
  );
  await clickButton('Claude Code is working · Stop', container);
  expect(stop).toHaveBeenCalledOnce();
  expect(container.textContent).toContain('Claude Code is working');
});
