import {
  Avatar,
  Badge,
  Button,
  Checkbox,
  Combobox,
  Command,
  type CommandOption,
  ContextMenu,
  Dialog,
  DropdownMenu,
  EmptyState,
  Field,
  HoverCard,
  Input,
  Kbd,
  type MenuEntry,
  PageHeader,
  Popover,
  Select,
  Table,
  TableCell,
  TableHead,
  TableRow,
  Tooltip,
  TooltipProvider,
} from '@batonai/ui/components';
import { Copy, ListChecks, MoreHorizontal, Plus, Search, Settings } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { type ComponentProps, useEffect, useState } from 'react';
import { ComponentWorkbench, WorkbenchMatrix } from './component-workbench';
import { CreateTask } from './create-task-demo';

const meta = { title: 'Components/Lists and Search', tags: ['catalog'] } satisfies Meta;
export default meta;

const people: readonly CommandOption[] = [
  {
    value: 'lin',
    label: '林晓',
    description: '产品工程',
    keywords: ['lin', 'lin xiao', 'gong cheng'],
  },
  { value: 'chen', label: '陈扬', description: '运行平台', keywords: ['chen', 'chen yang'] },
  { value: 'unassigned', label: '未分配', keywords: ['none'] },
  { value: 'archived', label: '吴明', description: '已退出工作区', disabled: true },
];
const commands: readonly CommandOption[] = [
  { value: 'create', label: '创建任务', group: '任务', shortcut: 'N' },
  { value: 'running', label: '查看运行', group: '任务' },
  { value: 'settings', label: '打开设置', group: '工作区', keywords: ['偏好', 'settings'] },
];
const modes = [
  { value: 'people', label: '负责人选择器' },
  { value: 'command', label: '全局命令面板' },
];
const initialTasks = [
  { id: 'task-1', title: '检查构建结果', assignee: '林晓', done: false },
  { id: 'task-2', title: '整理运行记录', assignee: '陈扬', done: true },
  { id: 'task-3', title: '同步工作区配置', assignee: '林晓', done: false },
];

function CommandLauncher({ onAction }: { onAction: (action: string) => void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const openCommand = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && !event.repeat) {
        event.preventDefault();
        setOpen((previous) => !previous);
      }
    };
    window.addEventListener('keydown', openCommand);
    return () => window.removeEventListener('keydown', openCommand);
  }, []);
  const select = (value: string) => {
    onAction(commands.find((option) => option.value === value)?.label ?? value);
    setOpen(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title="命令面板"
      trigger={
        <Button variant="outline">
          <Search aria-hidden="true" />
          打开命令面板 <Kbd>⌘ / Ctrl K</Kbd>
        </Button>
      }
    >
      <div className="mb-3 overflow-hidden rounded-lg border border-border">
        <Command
          label="搜索命令"
          placeholder="搜索任务或设置…"
          options={commands}
          onSelect={select}
        />
      </div>
    </Dialog>
  );
}

function TaskCreationTrigger(props: ComponentProps<typeof Button>) {
  return (
    <Tooltip content="创建任务">
      <Button {...props} variant="ghost" size="icon-sm" aria-label="创建任务">
        <Plus aria-hidden="true" />
      </Button>
    </Tooltip>
  );
}

function TaskList() {
  const [tasks, setTasks] = useState(initialTasks);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [peopleVisible, setPeopleVisible] = useState(true);
  const [result, setResult] = useState('');
  const visibleTasks = tasks.filter((task) => task.title.includes(query.trim()));
  const selectedVisibleCount = visibleTasks.filter((task) => selected.includes(task.id)).length;
  const all = selectedVisibleCount > 0 && selectedVisibleCount === visibleTasks.length;
  const clear = () => setQuery('');
  const addTask = (title: string) => {
    setTasks((previous) => [
      ...previous,
      { id: `task-${previous.length + 1}`, title, assignee: '未分配', done: false },
    ]);
    setQuery('');
    setResult(`已创建任务「${title}」`);
  };

  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <PageHeader
        title="任务"
        icon={<ListChecks />}
        filters={
          <Input
            aria-label="搜索任务"
            placeholder="搜索任务…"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
          />
        }
        actions={
          <>
            <Popover
              align="end"
              label="筛选与显示"
              trigger={
                <Button variant="ghost" size="icon-sm" aria-label="筛选与显示">
                  <Settings aria-hidden="true" />
                </Button>
              }
            >
              <div className="mb-3">
                <Field label="搜索任务">
                  {(control) => (
                    <Input
                      {...control}
                      value={query}
                      onChange={(event) => setQuery(event.currentTarget.value)}
                    />
                  )}
                </Field>
              </div>
              <Field label="显示负责人" layout="inline">
                {(control) => (
                  <Checkbox
                    {...control}
                    checked={peopleVisible}
                    onCheckedChange={(checked) => setPeopleVisible(checked === true)}
                  />
                )}
              </Field>
            </Popover>
            <CreateTask trigger={<TaskCreationTrigger />} onCreated={addTask} />
          </>
        }
      />
      {visibleTasks.length === 0 ? (
        <EmptyState
          kind="no-results"
          title="没有匹配的任务"
          action={
            <Button size="sm" variant="outline" onClick={clear}>
              清除筛选
            </Button>
          }
        />
      ) : (
        <Table aria-label="任务列表">
          <thead>
            <TableRow>
              <TableHead>
                <Checkbox
                  aria-label="选择所有可见任务"
                  checked={all || (selectedVisibleCount > 0 ? 'indeterminate' : false)}
                  onCheckedChange={(checked) => {
                    const visibleIds = visibleTasks.map((task) => task.id);
                    setSelected((previous) =>
                      checked === true
                        ? [...new Set([...previous, ...visibleIds])]
                        : previous.filter((id) => !visibleIds.includes(id)),
                    );
                  }}
                />
              </TableHead>
              <TableHead>任务</TableHead>
              {peopleVisible && <TableHead priority="secondary">负责人</TableHead>}
              <TableHead>状态</TableHead>
              <TableHead>
                <span className="sr-only">操作</span>
              </TableHead>
            </TableRow>
          </thead>
          <tbody>
            {visibleTasks.map((task) => {
              const checked = selected.includes(task.id);
              const items: MenuEntry[] = [
                {
                  id: 'copy',
                  label: '复制链接',
                  icon: <Copy size={14} aria-hidden="true" />,
                  onSelect: () => setResult(`已触发「${task.title}」的复制操作`),
                },
              ];
              return (
                <TableRow key={task.id} selected={checked}>
                  <TableCell>
                    <Checkbox
                      aria-label={`选择${task.title}`}
                      checked={checked}
                      onCheckedChange={(next) =>
                        setSelected((previous) =>
                          next === true
                            ? [...previous, task.id]
                            : previous.filter((id) => id !== task.id),
                        )
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <ContextMenu items={items}>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setResult(`已打开「${task.title}」`)}
                      >
                        {task.title}
                      </Button>
                    </ContextMenu>
                  </TableCell>
                  {peopleVisible && (
                    <TableCell priority="secondary">
                      <HoverCard
                        label="负责人信息"
                        trigger={
                          <Button variant="ghost" size="sm">
                            <Avatar name={task.assignee} size="sm" decorative />
                            {task.assignee}
                          </Button>
                        }
                      >
                        <p className="font-medium">{task.assignee}</p>
                        <p className="text-caption text-muted-foreground">工作区成员</p>
                      </HoverCard>
                    </TableCell>
                  )}
                  <TableCell>
                    <Badge variant={task.done ? 'success' : 'secondary'}>
                      {task.done ? '已完成' : '待处理'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <DropdownMenu
                      items={items}
                      align="end"
                      trigger={
                        <Button size="icon-sm" variant="ghost" aria-label={`${task.title}的操作`}>
                          <MoreHorizontal aria-hidden="true" />
                        </Button>
                      }
                    />
                  </TableCell>
                </TableRow>
              );
            })}
          </tbody>
        </Table>
      )}
      {(selected.length > 0 || result) && (
        <p role="status" className="px-3 py-2 text-caption text-muted-foreground">
          {result || `已选 ${selected.length} 项任务`}
        </p>
      )}
    </div>
  );
}

function ListsAndSearchWorkbench() {
  const [mode, setMode] = useState('people');
  const [assignee, setAssignee] = useState('lin');
  const [action, setAction] = useState('');
  const [revision, setRevision] = useState(0);
  const reset = () => {
    setMode('people');
    setAssignee('lin');
    setAction('');
    setRevision((value) => value + 1);
  };

  return (
    <TooltipProvider>
      <ComponentWorkbench
        title="列表与搜索"
        description="从键盘搜索负责人、执行命令，在可选择的任务表格里检查行操作。"
        source="Combobox · Command · Table · Avatar · HoverCard · PageHeader"
        status={
          mode === 'people'
            ? `负责人 · ${people.find((person) => person.value === assignee)?.label ?? '未分配'}`
            : action || '按 ⌘ / Ctrl K 打开命令面板'
        }
        onReset={reset}
        preview={
          mode === 'people' ? (
            <div className="max-w-sm">
              <Field label="负责人">
                {(control) => (
                  <Combobox
                    {...control}
                    label="搜索负责人"
                    options={people}
                    value={assignee}
                    onValueChange={setAssignee}
                  />
                )}
              </Field>
            </div>
          ) : (
            <CommandLauncher onAction={setAction} />
          )
        }
        inspector={
          <Field label="交互样例">
            {(control) => (
              <Select {...control} options={modes} value={mode} onValueChange={setMode} />
            )}
          </Field>
        }
        matrix={
          <WorkbenchMatrix
            examples={[
              {
                label: '头像尺寸与回退',
                sample: (
                  <div className="flex items-center gap-2">
                    <Avatar name="林晓" size="sm" />
                    <Avatar name="陈扬" />
                    <Avatar name="王可" size="lg" src="data:image/png;base64,invalid" />
                  </div>
                ),
              },
              {
                label: '选择器禁用',
                sample: (
                  <Combobox
                    disabled
                    label="搜索负责人"
                    options={people}
                    value="lin"
                    onValueChange={setAssignee}
                  />
                ),
              },
              {
                label: '快捷键提示',
                sample: (
                  <div className="flex flex-wrap items-center gap-2">
                    <Kbd>⌘ K</Kbd>
                    <Kbd>Ctrl K</Kbd>
                    <Kbd>Esc</Kbd>
                  </div>
                ),
              },
              {
                label: '无筛选页头',
                sample: <PageHeader title="运行" icon={<ListChecks />} />,
              },
            ]}
          />
        }
        scenario={<TaskList key={revision} />}
        specification="Combobox 用于在一组值中选择，Command 用于执行动作。Table 提供语义表格与行状态，筛选和选择逻辑由页面管理。PageHeader 按容器宽度收起中间筛选，保留右侧操作。"
        code={`<Combobox
  label="搜索负责人"
  options={people}
  value={assignee}
  onValueChange={setAssignee}
/>`}
      />
    </TooltipProvider>
  );
}

export const Workbench: StoryObj<typeof meta> = { render: () => <ListsAndSearchWorkbench /> };
