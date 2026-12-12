import { expect, it } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { DocumentStatus } from './document-status';

it('reports invalid YAML and actual UTF-8 capacity instead of a fixed preview count', async () => {
  const value = '---\ntitle: [\n---\n你好';
  const { container } = await renderUi(<DocumentStatus value={value} editable />);
  expect(container.textContent).toContain(`${new TextEncoder().encode(value).length} B / 8 KB`);
  expect(container.textContent).toContain('YAML 元数据或容量异常');
  expect(container.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe(
    String(new TextEncoder().encode(value).length),
  );
});

it('keeps generated indexes uncapped and omits the entry capacity meter', async () => {
  const { container } = await renderUi(<DocumentStatus value={'a'.repeat(9000)} maxBytes={null} />);
  expect(container.textContent).toContain('9000 B');
  expect(container.textContent).not.toContain('异常');
  expect(container.querySelector('[role="progressbar"]')).toBeNull();
});

it('reports a domain validation rejection even when the text has no YAML syntax error', async () => {
  const { container } = await renderUi(
    <DocumentStatus value="Text without required frontmatter" invalidDocument />,
  );
  expect(container.textContent).toContain('YAML 元数据或容量异常');
  expect(container.textContent).not.toContain('YAML 元数据正常');
});
