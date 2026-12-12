import assert from 'node:assert/strict';
import { expect, it } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { Spinner } from './spinner';

it('announces loading and merges the size, tone and caller classes', async () => {
  const { container } = await renderUi(<Spinner size="sm" tone="muted" className="mx-1" />);
  const spinner = container.querySelector('[role="status"]');
  assert(spinner);
  expect(spinner.getAttribute('aria-label')).toBe('加载中…');
  expect(spinner.classList.contains('size-3.5')).toBe(true);
  expect(spinner.classList.contains('text-muted-foreground')).toBe(true);
  expect(spinner.classList.contains('mx-1')).toBe(true);
});
