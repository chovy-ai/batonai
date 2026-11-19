import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { Tabs } from './tabs';

it('marks only tabs that need attention without changing selection', () => {
  const container = document.createElement('div');
  container.innerHTML = renderToStaticMarkup(
    <Tabs
      label="任务视图"
      defaultValue="tasks"
      items={[
        { value: 'tasks', label: '任务', content: '任务列表' },
        { value: 'runs', label: '运行记录', content: '构建结果', needsAttention: true },
      ]}
    />,
  );

  const [tasks, runs] = container.querySelectorAll('[role="tab"]');
  expect(tasks?.getAttribute('aria-selected')).toBe('true');
  expect(tasks?.hasAttribute('aria-description')).toBe(false);
  expect(tasks?.querySelector('[data-slot="attention-dot"]')).toBeNull();
  expect(runs?.getAttribute('aria-selected')).toBe('false');
  expect(runs?.getAttribute('aria-description')).toBe('需要关注');
  expect(runs?.querySelector('[data-slot="attention-dot"]')?.getAttribute('aria-hidden')).toBe(
    'true',
  );
});
