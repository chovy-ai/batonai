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
