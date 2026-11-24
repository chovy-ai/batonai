import { expect, it } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { GuideEmptyState } from './guide-empty-state';

it('names the region by its heading and hides the decorative table headings', async () => {
  const { container } = await renderUi(
    <GuideEmptyState
      label="智能体"
      title="创建第一个智能体"
      description="配置指令和技能。"
      action={<button type="button">创建智能体</button>}
      columns={['智能体', '状态']}
      illustration={<p>配置示例</p>}
    />,
  );
  const region = container.querySelector('section');
  const heading = container.querySelector('h2');
  expect(region?.getAttribute('aria-labelledby')).toBe(heading?.id);
  expect(region?.textContent).toContain('配置示例');
  expect(region?.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
});
