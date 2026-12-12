import { expect, it } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { Badge } from '../badge/badge';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { LabelBadge } from './label-badge';

it('keeps the complete label and badge available when the label changes', async () => {
  const { container, rerender } = await renderUi(
    <TooltipProvider>
      <LabelBadge label="本地浏览器">
        <Badge>STDIO</Badge>
      </LabelBadge>
    </TooltipProvider>,
  );
  expect(container.textContent).toBe('本地浏览器STDIO');
  await rerender(
    <TooltipProvider>
      <LabelBadge label="远程设计服务">
        <Badge>HTTP</Badge>
      </LabelBadge>
    </TooltipProvider>,
  );
  expect(container.textContent).toBe('远程设计服务HTTP');
  expect(container.querySelectorAll('[data-slot=badge]')).toHaveLength(1);
});
