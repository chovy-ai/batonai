import { expect, it, vi } from 'vitest';
import { clickButton, renderUi } from '../../test-support/render-ui';
import { SettingsDialog } from './settings-dialog';

const groups = [
  {
    id: 'profile',
    label: '设置',
    sections: [
      { id: 'general', label: '通用' },
      { id: 'memory', label: '记忆' },
    ],
  },
];

it('locates a section and asks before switching away with a dirty draft', async () => {
  const onSectionChange = vi.fn();
  const onDiscard = vi.fn();
  await renderUi(
    <SettingsDialog
      open
      onOpenChange={vi.fn()}
      section="general"
      onSectionChange={onSectionChange}
      groups={groups}
      dirty
      onDiscard={onDiscard}
    >
      当前设置
    </SettingsDialog>,
  );
  expect(document.querySelector('[aria-current=true]')?.textContent).toBe('通用');
  await clickButton('记忆');
  expect(onSectionChange).not.toHaveBeenCalled();
  await clickButton('丢弃');
  expect(onDiscard).toHaveBeenCalledOnce();
  expect(onSectionChange).toHaveBeenCalledExactlyOnceWith('memory');
});

it('routes the independent close button through the unsaved-draft confirmation', async () => {
  const close = vi.fn();
  const discard = vi.fn();
  await renderUi(
    <SettingsDialog
      open
      onOpenChange={close}
      section="general"
      onSectionChange={vi.fn()}
      groups={groups}
      dirty
      onDiscard={discard}
      navigationHeader={<span>代码审查员</span>}
    >
      当前设置
    </SettingsDialog>,
  );
  expect(document.querySelector('[data-slot=settings-navigation]')?.textContent).toContain(
    '代码审查员',
  );
  await clickButton('关闭');
  expect(close).not.toHaveBeenCalled();
  await clickButton('丢弃');
  expect(discard).toHaveBeenCalledOnce();
  expect(close).toHaveBeenCalledExactlyOnceWith(false);
});
