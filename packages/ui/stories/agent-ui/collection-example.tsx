import { usePersistCallback } from '@batonai/ui';
import {
  Avatar,
  Button,
  type CollectionColumn,
  CollectionList,
  type CollectionSort,
} from '@batonai/ui/components';
import { BookOpenText, Bot, ClaudeLogo, OpenAIBlossom, Trash } from '@batonai/ui/icons';
import { memo, useMemo, useState } from 'react';

const names = ['代码审查员', '性能分析师'];
const descriptions = [
  '审查前端 PR，重点看可访问性和性能，结论写在 PR 评论里。',
  '分析页面性能，检查加载时间和渲染瓶颈。',
];
const rows = Array.from({ length: 26 }, (_, index) => ({
  id: String(index),
  name: names[index % names.length] ?? '',
  description: descriptions[index % names.length],
  model: index % 2 === 0 ? 'Claude Code' : 'Codex',
  emoji: index % 2 === 0 ? '🌈' : '⚡',
}));

type ExampleRow = (typeof rows)[number];
const columns: readonly CollectionColumn<ExampleRow>[] = [
  {
    id: 'name',
    label: '智能体',
    width: '2xl',
    sortable: true,
    render: (row) => (
      <span className="flex min-w-0 items-center gap-2">
        <span className="relative inline-flex shrink-0">
          <Avatar name={row.name} fallback={row.emoji} size="xs" decorative />
          <span
            aria-hidden="true"
            className="absolute right-0 bottom-0 size-1 rounded-full bg-success-foreground"
          />
        </span>
        <span className="shrink-0">{row.name}</span>
        <span className="truncate text-label font-normal text-muted-foreground">
          {row.description}
        </span>
      </span>
    ),
  },
  {
    id: 'status',
    label: '状态',
    width: 'lg',
    render: () => (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <span className="size-1.5 rounded-full bg-success-foreground" />
        可用
      </span>
    ),
  },
  {
    id: 'provider',
    label: 'Provider',
    width: 'xl',
    priority: 'secondary',
    render: (row) => (
      <span className="flex items-center gap-1.5 text-caption text-muted-foreground">
        {row.model === 'Codex' ? <OpenAIBlossom size={14} /> : <ClaudeLogo size={14} />}
        {row.model}
      </span>
    ),
  },
  { id: 'model', label: '模型', width: 'grow', priority: 'secondary', render: () => '—' },
];

const referenceRows = rows.slice(0, 2);

const id = (row: ExampleRow) => row.id;
const label = (row: ExampleRow) => row.name;
const copyId = {
  label: '复制智能体 ID',
  copiedLabel: '已复制智能体 ID',
  errorLabel: '复制智能体 ID 失败，请重试',
};

export const CollectionExample = memo(function CollectionExample({
  loading,
  reference,
}: {
  loading?: boolean;
  reference?: boolean;
}) {
  const [sort, setSort] = useState<CollectionSort>();
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [opened, setOpened] = useState<string>();
  const [showProvider, setShowProvider] = useState(true);
  const visible = useMemo(
    () => (showProvider ? ['name', 'status', 'provider', 'model'] : ['name', 'status', 'model']),
    [showProvider],
  );
  const shownRows = reference ? referenceRows : rows;
  const ordered = useMemo(() => {
    if (!sort) {
      return shownRows;
    }
    const factor = sort.direction === 'ascending' ? 1 : -1;
    return [...shownRows].sort((a, b) => factor * a.name.localeCompare(b.name, 'zh-CN'));
  }, [sort, shownRows]);
  const open = usePersistCallback((row: ExampleRow) => setOpened(row.name));
  const rowMenu = useMemo(
    () => (row: ExampleRow) => [
      { id: 'open', label: '打开', icon: <BookOpenText size={14} />, onSelect: () => open(row) },
    ],
    [],
  );
  const toggle = usePersistCallback(() => setShowProvider((value) => !value));
  const clear = usePersistCallback(() => setSelected(new Set()));

  return (
    <section
      aria-label="智能体列表"
      className={
        reference
          ? 'flex h-full w-full min-h-0 flex-col overflow-hidden border border-border bg-card'
          : 'flex h-96 min-h-0 flex-col overflow-hidden rounded-xl border border-border bg-card'
      }
    >
      <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border px-3">
        <span className="flex items-center gap-2 truncate text-body font-medium">
          <Bot size={16} aria-hidden="true" />
          {opened ?? '全部智能体'}
        </span>
        <Button size="sm" variant="ghost" aria-pressed={showProvider} onClick={toggle}>
          显示 Provider
        </Button>
      </div>
      <CollectionList
        label="智能体"
        columns={columns}
        visibleColumnIds={visible}
        rows={ordered}
        getRowId={id}
        getRowLabel={label}
        sort={sort}
        onSortChange={setSort}
        selectedIds={selected}
        onSelectionChange={setSelected}
        getRowMenu={rowMenu}
        copyId={copyId}
        onOpen={open}
        loading={loading}
        batchActions={
          <Button variant="ghost" size="sm" onClick={clear}>
            <Trash aria-hidden="true" />
            归档智能体
          </Button>
        }
      />
    </section>
  );
});
