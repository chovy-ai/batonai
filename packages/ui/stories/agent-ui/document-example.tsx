import { usePersistCallback } from '@batonai/ui';
import {
  Button,
  CodeEditor,
  ConversationMarkdown,
  FileTree,
  type FileTreeNode,
  MarkdownEditor,
  UnsavedBar,
} from '@batonai/ui/components';
import { memo, useState } from 'react';

const documentText =
  '---\ntitle: 使用测试校验改动\ndescription: 提交前检查测试结果。\n---\n\n# 使用测试校验改动\n\n运行与本次修改相关的测试，并记录结果。';
const instructions = '# 检查代码\n\n阅读改动和相关测试。\n\n- 确认改动的行为。\n- 说明验证结果。';
const files: readonly FileTreeNode[] = [
  { kind: 'file', id: 'index', label: 'MEMORY.md', icon: 'lock' },
  {
    id: 'feedback',
    kind: 'folder',
    label: 'feedback',
    count: 1,
    children: [{ kind: 'file', id: 'test', label: 'verify-tests.md' }],
  },
  { id: 'project', kind: 'folder', label: 'project', count: 0, children: [] },
  { id: 'trash', kind: 'folder', label: '.trash', icon: 'trash', count: 0, children: [] },
];

export const DocumentExample = memo(function DocumentExample({
  variant,
}: {
  variant: 'code' | 'markdown' | 'tree' | 'unsaved';
}) {
  const [value, setValue] = useState(variant === 'code' ? documentText : instructions);
  const [selected, setSelected] = useState('index');
  const [count, setCount] = useState(2);
  const clear = usePersistCallback(() => setCount(0));
  if (variant === 'markdown') {
    return (
      <MarkdownEditor
        label="指令"
        value={value}
        maxLength={4000}
        onChange={setValue}
        actions={<Button>保存</Button>}
      />
    );
  }
  if (variant === 'tree') {
    return (
      <div className="min-h-56 w-64 rounded-lg border border-border bg-background p-2">
        <FileTree label="记忆" nodes={files} selectedId={selected} onSelect={setSelected} />
      </div>
    );
  }
  if (variant === 'unsaved') {
    return (
      <section
        aria-label="SKILL.md"
        className="flex min-h-48 flex-col justify-between rounded-lg border border-border bg-card"
      >
        <div className="p-4">
          <ConversationMarkdown text={instructions} />
        </div>
        <UnsavedBar count={count} onDiscard={clear} onSave={clear} />
      </section>
    );
  }
  return (
    <div className="h-96 overflow-hidden rounded-lg border border-border">
      <CodeEditor label="记忆文档" value={value} maxBytes={8192} onChange={setValue} />
    </div>
  );
});
