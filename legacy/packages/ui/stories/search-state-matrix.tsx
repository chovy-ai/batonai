import {
  Combobox,
  type CommandOption,
  Field,
  FilterChip,
  MultiSelect,
  SearchInput,
  Table,
  TableCell,
  TableHead,
  TableRow,
} from '@batonai/ui/components';
import { ListFilter } from '@batonai/ui/icons';
import { useEffect, useState } from 'react';

const assigneePlaceholder = '请选择';

const people: readonly CommandOption[] = [
  {
    value: 'lin',
    label: '林晓',
    description: '产品工程',
    group: '工作区成员',
    keywords: ['lin xiao', 'chan pin'],
  },
  {
    value: 'chen',
    label: '陈扬',
    description: '运行平台',
    group: '工作区成员',
    keywords: ['chen yang', 'yun xing'],
  },
  {
    value: 'archived',
    label: '吴明',
    description: '已退出工作区',
    group: '工作区成员',
    disabled: true,
  },
  { value: 'unassigned', label: '未分配', group: '分配', keywords: ['none'] },
];

const statusOptions: readonly CommandOption[] = [
  { value: 'queued', label: '排队中' },
  { value: 'running', label: '运行中' },
  { value: 'waiting', label: '等待你处理' },
  { value: 'completed', label: '已完成' },
  { value: 'failed', label: '失败' },
];

const remoteDirectory: readonly CommandOption[] = [
  ...people,
  {
    value: 'zhou',
    label: '周宁',
    description: '桌面客户端',
    group: '远程目录',
    keywords: ['zhou ning', 'desktop'],
  },
  {
    value: 'he',
    label: '何川',
    description: '本地服务',
    group: '远程目录',
    keywords: ['he chuan', 'local'],
  },
];

function AssigneeExample({
  label,
  initialValue,
  disabled,
  required,
}: {
  label: string;
  initialValue?: string;
  disabled?: boolean;
  required?: boolean;
}) {
  const [value, setValue] = useState(initialValue);
  const props = {
    label: '搜索负责人',
    placeholder: assigneePlaceholder,
    searchPlaceholder: '输入姓名或拼音…',
    emptyText: '没有匹配的成员',
    options: people,
    value,
    onValueChange: setValue,
    disabled,
  };

  const displayedLabel =
    people.find((person) => person.value === value)?.label ?? assigneePlaceholder;

  return required ? (
    <Field label="负责人" error={value ? undefined : '请选择负责人。'}>
      {(control) => <Combobox {...props} {...control} />}
    </Field>
  ) : (
    <Combobox {...props} aria-label={`${label}：${displayedLabel}`} />
  );
}

function AsyncAssigneeExample({
  label,
  initialValue,
  initialSelectedLabel,
  forceLoading = false,
}: {
  label: string;
  initialValue?: string;
  initialSelectedLabel?: string;
  forceLoading?: boolean;
}) {
  const [value, setValue] = useState(initialValue);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(forceLoading);
  const [results, setResults] = useState<readonly CommandOption[]>(
    forceLoading ? [] : remoteDirectory.slice(0, 3),
  );

  useEffect(() => {
    if (forceLoading) {
      setLoading(true);
      setResults([]);
      return;
    }
    setLoading(true);
    const timer = window.setTimeout(() => {
      const normalized = query.trim().toLowerCase();
      setResults(
        normalized
          ? remoteDirectory.filter((option) =>
              [option.label, option.description ?? '', ...(option.keywords ?? [])]
                .join(' ')
                .toLowerCase()
                .includes(normalized),
            )
          : remoteDirectory.slice(0, 4),
      );
      setLoading(false);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [forceLoading, query]);

  const selectedLabel =
    remoteDirectory.find((person) => person.value === value)?.label ??
    (value === initialValue ? initialSelectedLabel : undefined);

  return (
    <Combobox
      label="远程搜索成员"
      aria-label={`${label}：${selectedLabel ?? assigneePlaceholder}`}
      placeholder={assigneePlaceholder}
      searchPlaceholder="输入姓名、团队或拼音…"
      emptyText="没有匹配的成员"
      loadingText="搜索成员中…"
      options={results}
      value={value}
      selectedLabel={value === initialValue ? initialSelectedLabel : undefined}
      onValueChange={setValue}
      searchValue={query}
      onSearchChange={setQuery}
      loading={loading}
    />
  );
}

function MultiSelectExample({
  initialValue,
  disabled,
}: {
  initialValue: string[];
  disabled?: boolean;
}) {
  const [value, setValue] = useState<string[]>(initialValue);
  return (
    <MultiSelect
      label="筛选状态"
      placeholder="选择状态"
      searchPlaceholder="搜索状态…"
      options={statusOptions}
      value={value}
      onValueChange={setValue}
      disabled={disabled}
    />
  );
}

function FilterToolbarExample() {
  const [query, setQuery] = useState('');
  const [statuses, setStatuses] = useState<string[]>(['running', 'waiting']);
  const [assignees, setAssignees] = useState<string[]>([]);
  const [onlyMine, setOnlyMine] = useState(true);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="w-56 max-w-full">
        <SearchInput
          aria-label="筛选关键词"
          placeholder="搜索任务或编号…"
          surface="transparent"
          value={query}
          onValueChange={setQuery}
        />
      </div>
      <MultiSelect
        variant="filter"
        label="状态"
        icon={<ListFilter aria-hidden="true" />}
        options={statusOptions}
        value={statuses}
        onValueChange={setStatuses}
      />
      <MultiSelect
        variant="filter"
        label="负责人"
        options={people}
        value={assignees}
        onValueChange={setAssignees}
      />
      <FilterChip
        label="仅看我负责"
        active={onlyMine}
        aria-pressed={onlyMine}
        onClick={() => setOnlyMine((previous) => !previous)}
        onClear={() => setOnlyMine(false)}
      />
    </div>
  );
}

export function SearchStateMatrix() {
  return (
    <div className="grid min-w-0 gap-2">
      <FilterToolbarExample />
      <Table aria-label="选择器状态">
        <thead>
          <tr data-slot="table-row" className="h-(--baton-row-height) border-b border-border">
            <TableHead>选择器</TableHead>
            <TableHead>未选择</TableHead>
            <TableHead>已选择</TableHead>
            <TableHead>必填校验 / 加载态 / 多选</TableHead>
            <TableHead>禁用</TableHead>
          </tr>
        </thead>
        <tbody>
          <TableRow>
            <TableHead scope="row">本地列表</TableHead>
            <TableCell>
              <AssigneeExample label="选择负责人" />
            </TableCell>
            <TableCell>
              <AssigneeExample label="更改负责人" initialValue="lin" />
            </TableCell>
            <TableCell>
              <div className="min-w-24">
                <AssigneeExample label="负责人" required />
              </div>
            </TableCell>
            <TableCell>
              <AssigneeExample label="负责人选择已禁用" initialValue="chen" disabled />
            </TableCell>
          </TableRow>
          <TableRow>
            <TableHead scope="row">异步搜索</TableHead>
            <TableCell>
              <AsyncAssigneeExample label="异步搜索负责人" />
            </TableCell>
            <TableCell>
              <AsyncAssigneeExample
                label="异步已选回显"
                initialValue="zhou"
                initialSelectedLabel="周宁"
              />
            </TableCell>
            <TableCell>
              <AsyncAssigneeExample label="异步加载中示例" forceLoading />
            </TableCell>
            <TableCell>
              <span className="text-caption text-muted-foreground">
                <span aria-hidden="true">—</span>
                <span className="sr-only">不适用</span>
              </span>
            </TableCell>
          </TableRow>
          <TableRow>
            <TableHead scope="row">多选状态</TableHead>
            <TableCell>
              <MultiSelectExample initialValue={[]} />
            </TableCell>
            <TableCell>
              <MultiSelectExample initialValue={['running', 'waiting']} />
            </TableCell>
            <TableCell>
              <MultiSelectExample initialValue={['queued', 'running', 'failed']} />
            </TableCell>
            <TableCell>
              <MultiSelectExample initialValue={['completed']} disabled />
            </TableCell>
          </TableRow>
        </tbody>
      </Table>
    </div>
  );
}
