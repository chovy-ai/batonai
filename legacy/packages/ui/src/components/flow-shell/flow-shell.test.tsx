import { expect, it, vi } from 'vitest';
import { clickButton, renderUi } from '../../test-support/render-ui';
import { FlowShell } from './flow-shell';

it('renders step progress and the supplied body and footer', async () => {
  const close = vi.fn();
  const { container } = await renderUi(
    <FlowShell
      title="创建智能体"
      steps={['选择 Provider', '配置', '完成']}
      current={1}
      onClose={close}
      actions={<button type="button">下一步</button>}
    >
      配置智能体
    </FlowShell>,
  );
  expect(container.textContent).toContain('配置智能体');
  expect(container.querySelector('footer')?.textContent).toBe('第 2 步，共 3 步下一步');
  await clickButton('关闭');
  expect(close).toHaveBeenCalledOnce();
});
