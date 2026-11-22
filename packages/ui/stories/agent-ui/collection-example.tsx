import { usePersistCallback } from '@batonai/ui';
import {
  Avatar,
  Button,
  type CollectionColumn,
  CollectionList,
  type CollectionSort,
} from '@batonai/ui/components';
import { BookOpenText, Trash } from '@batonai/ui/icons';
import { memo, useMemo, useState } from 'react';

const names = ['审查代码', '整理测试报告', '定位构建错误', '检查接口文档'];
const rows = Array.from({ length: 26 }, (_, index) => ({
  id: String(index),
  name: names[index % names.length] ?? '',
  description: '使用本机 Provider 执行任务',
  model: index % 2 === 0 ? 'Codex' : 'Claude Code',
}));

type ExampleRow = (typeof rows)[number];
const columns: readonly CollectionColumn<ExampleRow>[] = [
  {
    id: 'name',
    label: '智能体',
    sortable: true,
    render: (row) => (
      <span className="flex min-w-0 items-center gap-2">
        <Avatar name={row.name} size="sm" decorative />
        <span className="shrink-0">{row.name}</span>
        <span className="truncate text-label font-normal text-muted-foreground">
          {row.description}
        </span>
      </span>
    ),
  },
  { id: 'model', label: 'Provider', priority: 'secondary', render: (row) => row.model },
  {
    id: 'status',
    label: '状态',
    render: () => (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <span className="size-1.5 rounded-full bg-success-foreground" />
        可用
      </span>
    ),
  },
];

const id = (row: ExampleRow) => row.id;
const label = (row: ExampleRow) => row.name;

export const CollectionExample = memo(function CollectionExample({
  loading,
}: {
  loading?: boolean;
}) {
  const [sort, setSort] = useState<CollectionSort>();
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [opened, setOpened] = useState<string>();
  const [showProvider, setShowProvider] = useState(true);
  const visible = useMemo(
    () => (showProvider ? ['name', 'model', 'status'] : ['name', 'status']),
    [showProvider],
  );
  const ordered = useMemo(() => {
    if (!sort) {
      return rows;
    }
    const factor = sort.direction === 'ascending' ? 1 : -1;
    return [...rows].sort((a, b) => factor * a.name.localeCompare(b.name, 'zh-CN'));
  }, [sort]);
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
      className="flex h-96 min-h-0 flex-col overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border px-3">
        <span className="truncate text-label">{opened ?? '全部智能体'}</span>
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
