import { expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { CodeEditor } from './code-editor';
import { frontmatterDiagnostics } from './frontmatter';

vi.mock('./code-editor-runtime', () => ({
  mountCodeEditor: vi.fn((_host, _options, _onChange, report) => {
    report({ errors: 1, warnings: 0, line: 3, column: 7 });
    return { dispose: vi.fn(), update: vi.fn() };
  }),
}));

it('reports UTF-8 byte size, position and diagnostics', async () => {
  const { container } = await renderUi(<CodeEditor label="记忆" value="记忆" maxBytes={8192} />);
  expect(container.textContent).toContain('6 B / 8 KB');
  expect(container.textContent).toContain('第 3 行，第 7 列');
  expect(container.textContent).toMatch(/YAML 错误\s*1/u);
});

it('validates only the leading YAML document and preserves source positions', () => {
  const content = '---\r\ntitle: [\r\n---\r\n# 标题';
  expect(frontmatterDiagnostics(content)[0]).toMatchObject({ severity: 'error', start: 15 });
  expect(frontmatterDiagnostics('# 标题\n---\na: [')).toEqual([]);
  expect(frontmatterDiagnostics('---\ntitle: 示例\n---\n# 标题')).toEqual([]);
});
