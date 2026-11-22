import { expect, it, vi } from 'vitest';
import { clickButton, renderUi } from '../../test-support/render-ui';
import { formatEnvText, parseEnvText } from './env-text';
import { KeyValueEditor } from './key-value-editor';

const rows = [{ id: 'one', key: 'EDITOR', value: 'baton # example\n"quoted"' }];

it('hides values until explicitly revealed and initializes the bulk draft', async () => {
  const onChange = vi.fn();
  const { container } = await renderUi(
    <KeyValueEditor label="环境变量" rows={rows} onChange={onChange} />,
  );
  expect(container.querySelector('input[aria-label="值 1"]')?.getAttribute('type')).toBe(
    'password',
  );
  await clickButton('显示值');
  expect(container.querySelector('input[aria-label="值 1"]')?.getAttribute('type')).toBe('text');
  await clickButton('批量编辑');
  expect(container.querySelector('textarea')?.value).toBe(formatEnvText(rows));
  await clickButton('逐条编辑');
  expect(onChange).not.toHaveBeenCalled();
});

it('round-trips quoted content and identifies duplicate keys', () => {
  expect(parseEnvText(formatEnvText(rows))).toEqual({
    entries: [{ key: rows[0]?.key, value: rows[0]?.value }],
  });
  expect(parseEnvText('MODE=read\nMODE=write')).toEqual({ invalidLine: 2 });
});
