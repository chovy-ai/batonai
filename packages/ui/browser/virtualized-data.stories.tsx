import { CodeBlock, CollectionList, DiffViewer, FileTree } from '@batonai/ui/components';
import type { Meta } from '@storybook/react-vite';

const meta = { title: 'Browser/Virtualized Data', tags: ['!dev'] } satisfies Meta;
export default meta;

const rows = Array.from({ length: 1000 }, (_, index) => ({
  id: String(index + 1),
  label: `任务 ${index + 1}`,
}));
const columns = [
  { id: 'name', label: '任务名称', render: (row: (typeof rows)[number]) => row.label },
];
const nodes = rows.map(({ id }) => ({ id, label: `file-${id}.ts`, kind: 'file' as const }));
const output = rows.map(({ id }) => `output ${id}`).join('\n');
const patch = `@@ -1,1000 +1,1000 @@\n${rows.map(({ id }) => ` line ${id}`).join('\n')}`;
const getId = (row: (typeof rows)[number]) => row.id;
const getLabel = (row: (typeof rows)[number]) => row.label;
const ignore = () => {};

export const Collection = {
  render: () => (
    <div className="h-80">
      <CollectionList
        label="任务清单"
        rows={rows}
        columns={columns}
        getRowId={getId}
        getRowLabel={getLabel}
        onSelectionChange={ignore}
      />
    </div>
  ),
};

export const Tree = {
  render: () => (
    <div className="flex h-80 flex-col">
      <FileTree label="文件树" nodes={nodes} onSelect={ignore} />
    </div>
  ),
};

export const Text = {
  render: () => (
    <div className="grid min-w-0 gap-3">
      <CodeBlock title="构建输出" code={output} appearance="log" />
      <CodeBlock title="源代码" code={output} highlightLine={900} />
      <DiffViewer patch={patch} />
    </div>
  ),
};
