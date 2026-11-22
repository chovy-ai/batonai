import { expect, it, vi } from 'vitest';
import { clickButton, renderUi } from '../../test-support/render-ui';
import { AvatarPicker } from './avatar-picker';

it('previews the supplied emoji and returns a new selection', async () => {
  const onChange = vi.fn();
  const onOpenChange = vi.fn();
  await renderUi(
    <AvatarPicker
      name="审查代码"
      emoji="🤖"
      emojis={['🤖', '🦊']}
      open
      onOpenChange={onOpenChange}
      onChange={onChange}
    />,
  );
  expect(document.querySelector('[data-slot=avatar-picker] [role=img]')?.textContent).toContain(
    '🤖',
  );
  await clickButton('更换头像');
  await clickButton('🦊');
  expect(onChange).toHaveBeenCalledExactlyOnceWith({ kind: 'emoji', emoji: '🦊' });
  expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
});
