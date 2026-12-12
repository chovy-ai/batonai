import { usePersistCallback } from '@batonai/ui';
import { Button, CodeEditor, DropdownMenu, FileTree, SearchInput } from '@batonai/ui/components';
import { BookOpen, Copy, Ellipsis, FileText, FolderOpen, Lock, Trash } from '@batonai/ui/icons';
import { memo, useMemo, useState } from 'react';
import { memoryFiles as files, memory } from './sample-documents';

const expanded = ['feedback', 'project', 'general', 'reference'];
const labels = files.flatMap((node) =>
  node.kind === 'folder'
    ? node.children.flatMap((child) =>
        child.kind === 'file' ? [child.label] : child.children.map(({ label }) => label),
      )
    : [],
);

export const MemoryExample = memo(function MemoryExample({
  empty = false,
  editing = false,
  panelOnly = false,
}: {
  empty?: boolean;
  editing?: boolean;
  panelOnly?: boolean;
}) {
  const [selected, setSelected] = useState(editing ? 'severity' : 'index');
  const [search, setSearch] = useState('');
  const [value, setValue] = useState(memory);
  const [copied, setCopied] = useState(false);
  const copy = usePersistCallback(() => {
    void navigator.clipboard.writeText('/memory').then(
      () => setCopied(true),
      () => setCopied(false),
    );
  });
  const [cleared, setCleared] = useState(empty);
  const clear = usePersistCallback(() => setCleared(true));
  const menu = useMemo(
    () => [{ id: 'clear', label: '清空记忆', icon: <Trash size={14} />, onSelect: clear }],
    [],
  );
  const nodes = useMemo(
    () =>
      cleared
        ? files.map((node) =>
            node.kind === 'folder'
              ? {
                  ...node,
                  count: 0,
                  children:
                    node.id === 'project'
                      ? [
                          {
                            id: 'general',
                            kind: 'folder' as const,
                            label: 'general',
                            children: [],
                            count: 0,
                          },
                        ]
                      : [],
                }
              : node,
          )
        : files,
    [cleared],
  );
  const index = selected === 'index';
  return (
    <div className="flex h-120 min-h-0">
      <FileTree
        label="记忆"
        nodes={nodes}
        selectedId={selected}
        defaultExpanded={expanded}
        onSelect={setSelected}
        header={
          <header className="flex h-9 min-w-0 items-center gap-2 pl-1">
            <FolderOpen size={16} className="text-muted-foreground" aria-hidden="true" />
            <code className="flex-1 text-label font-medium">memory</code>
            <span className="text-caption text-muted-foreground">
              {cleared ? '0 条记忆' : '4 条记忆'}
            </span>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={copied ? '已复制路径' : '复制记忆目录路径'}
              onClick={copy}
            >
              <Copy aria-hidden="true" />
            </Button>
            {!cleared && (
              <DropdownMenu
                align="end"
                items={menu}
                trigger={
                  <Button variant="ghost" size="icon-sm" aria-label="更多操作">
                    <Ellipsis aria-hidden="true" />
                  </Button>
                }
              />
            )}
          </header>
        }
        search={
          <SearchInput
            surface="transparent"
            aria-label="搜索记忆"
            placeholder="搜索记忆"
            value={search}
            onValueChange={setSearch}
          />
        }
        searchResults={
          search.trim() ? (
            <ul aria-label="搜索结果" className="text-label text-muted-foreground">
              {(cleared ? [] : labels)
                .filter((label) => label.includes(search.trim()))
                .map((label) => (
                  <li key={label}>{label}</li>
                ))}
            </ul>
          ) : undefined
        }
        footer={
          <p className="flex items-center gap-2 text-micro text-muted-foreground">
            <Lock size={14} aria-hidden="true" />
            存储在此设备
          </p>
        }
      />
      {!panelOnly && (
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex min-h-11 items-center gap-2 border-b border-border px-4 py-3.5 text-label">
            {index ? (
              <BookOpen size={14} className="text-link" />
            ) : (
              <FileText size={14} className="text-link" />
            )}
            <span className="flex-1 truncate">
              {index ? 'MEMORY.md' : 'feedback / prefer-severity-order.md'}
            </span>
            {index ? (
              <span className="flex items-center gap-1 rounded-full bg-muted px-2 text-caption">
                <Lock size={12} />
                自动生成 · 只读
              </span>
            ) : (
              <>
                <span className="rounded-lg bg-muted p-1 text-caption">编辑　预览</span>
                <Button variant="ghost" size="icon-sm" aria-label="删除记忆">
                  <Trash aria-hidden="true" />
                </Button>
                <Button size="sm" disabled>
                  保存
                </Button>
              </>
            )}
          </header>
          {editing ? (
            <div className="min-h-0 flex-1">
              <CodeEditor label="记忆文档" maxBytes={8192} value={value} onChange={setValue} />
            </div>
          ) : (
            <div className="grid flex-1 place-items-center px-4 text-center text-caption text-muted-foreground">
              {cleared
                ? '还没有记忆。智能体在对话中学到需要长期记住的内容时会写到这里。'
                : '加载中…'}
            </div>
          )}
        </div>
      )}
    </div>
  );
});
