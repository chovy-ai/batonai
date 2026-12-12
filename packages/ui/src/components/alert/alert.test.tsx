import assert from 'node:assert/strict';
import { expect, it } from 'vitest';
import { Info } from '../../icons';
import { renderUi } from '../../test-support/render-ui';
import { Button } from '../button/button';
import { CommandShortcut } from '../command/command-shortcut';
import { Alert } from './alert';
import { AlertAction } from './alert-action';
import { AlertDescription } from './alert-description';
import { AlertTitle } from './alert-title';

it('routes memo-wrapped AlertTitle, AlertDescription, AlertAction, and leading icon into distinct slots', async () => {
  const { container } = await renderUi(
    <Alert variant="info">
      <Info data-testid="alert-icon" />
      <AlertTitle>同步状态</AlertTitle>
      <AlertDescription>已有 3 个新提交待拉取。</AlertDescription>
      <AlertAction>
        <Button size="xs" variant="outline">
          拉取
        </Button>
      </AlertAction>
    </Alert>,
  );

  const root = container.querySelector('[data-slot="alert"]');
  assert(root);
  const title = root.querySelector('[data-slot="alert-title"]');
  const description = root.querySelector('[data-slot="alert-description"]');
  const action = root.querySelector('[data-slot="alert-action"]');
  const icon = root.querySelector('[data-testid="alert-icon"]');
  assert(title);
  assert(description);
  assert(action);
  assert(icon);

  expect(title.parentElement).toBe(description.parentElement);
  expect(title.parentElement).not.toBe(icon.parentElement);
  expect(action.parentElement).not.toBe(icon.parentElement);
  expect(action.parentElement).not.toBe(title.parentElement);
});

it('splits CommandShortcut chord strings into individual Kbd pills inside KbdGroup', async () => {
  const { container } = await renderUi(<CommandShortcut>⌘⇧K</CommandShortcut>);
  const group = container.querySelector('[data-slot="command-shortcut"]');
  assert(group);
  const keys = Array.from(group.querySelectorAll('[data-slot="kbd"]')).map((el) => el.textContent);
  expect(keys).toEqual(['⌘', '⇧', 'K']);
});
