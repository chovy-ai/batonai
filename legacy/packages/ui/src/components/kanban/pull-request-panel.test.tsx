import { act } from 'react';
import { expect, it } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { PullRequestPanel } from './pull-request-panel';

it('retains supplied check states and URLs through collapse and expansion', async () => {
  const items = [
    {
      id: 'pr',
      title: 'Fix task ordering',
      href: 'https://github.com/chovy-ai/batonai/pull/1',
      number: 1,
      added: 4,
      removed: 2,
      checks: 'failed' as const,
      checksLabel: 'Checks failed',
    },
  ];
  const { container } = await renderUi(
    <PullRequestPanel title="Pull requests" emptyLabel="No data" items={items} />,
  );
  expect(container.querySelector('a')?.getAttribute('href')).toBe(items[0]?.href);
  expect(container.textContent).toContain('Checks failed');
  const toggle = container.querySelector('button');
  await act(async () => toggle?.click());
  expect(container.querySelector('a')).toBeNull();
  await act(async () => toggle?.click());
  expect(container.textContent).toContain('Checks failed');
});
it('shows the provided empty state without inventing counts or check results', async () => {
  const { container } = await renderUi(
    <PullRequestPanel title="Pull requests" emptyLabel="No linked pull request data" items={[]} />,
  );
  expect(container.textContent).toContain('No linked pull request data');
  expect(container.querySelector('a')).toBeNull();
});
