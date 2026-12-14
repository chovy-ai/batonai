import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
  AlertTitle,
  AnchoredToastProvider,
  anchoredToastManager,
  Badge,
  Button,
  Collapsible,
  CollapsiblePanel,
  CollapsibleSectionHeader,
  CollapsibleTrigger,
  Combobox,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxPopup,
  ComboboxSearchInput,
  ComboboxTrigger,
  Dialog,
  DialogAction,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Input,
  Label,
  Menu,
  MenuCheckboxItem,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuItemDetail,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuRadioItemIndicator,
  MenuSearchInput,
  MenuSeparator,
  MenuShortcut,
  MenuSub,
  MenuSubPopup,
  MenuSubTrigger,
  MenuTrigger,
  Popover,
  PopoverClose,
  PopoverPopup,
  PopoverTitle,
  PopoverTrigger,
  ScrollArea,
  Select,
  SelectGroup,
  SelectGroupLabel,
  SelectItem,
  SelectPopup,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
  SharedTooltipProvider,
  SharedTooltipTrigger,
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetPopup,
  SheetTitle,
  ToastProvider,
  Tooltip,
  TooltipPopup,
  TooltipProvider,
  TooltipTrigger,
  toastManager,
} from '@batonai/ui/components';
import {
  CircleAlert,
  CircleCheck,
  Copy,
  FolderGit2,
  GitBranch,
  Info,
  Pencil,
  Pin,
  Plus,
  Search,
  Settings,
  Sparkles,
  Trash2,
  TriangleAlert,
} from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useRef, useState } from 'react';

const meta = { title: 'Overlays/MenusAndFeedback' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

interface BranchOption {
  readonly value: string;
  readonly label: string;
  readonly detail: string;
}

const BRANCH_OPTIONS: readonly BranchOption[] = [
  { value: 'main', label: 'main', detail: '默认分支' },
  { value: 'codex/t3-parity-alignment', label: 'codex/t3-parity-alignment', detail: '当前分支' },
  { value: 'feat/pr-review-drawer', label: 'feat/pr-review-drawer', detail: '2 小时前' },
  { value: 'fix/alert-slot-detection', label: 'fix/alert-slot-detection', detail: '昨天' },
  { value: 'chore/token-audit', label: 'chore/token-audit', detail: '3 天前' },
];

const SCROLL_ROWS = Array.from({ length: 18 }, (_, index) => ({
  id: `commit-${index + 1}`,
  sha: (0xa1b2c3 + index * 17).toString(16),
  message: `提交记录 #${index + 1}：同步浮层与菜单原语样式规范`,
  time: `${index + 1} 分钟前`,
}));

function DialogDemo() {
  const [open, setOpen] = useState(true);
  return (
    <div className="flex min-h-140 items-center justify-center bg-background p-8">
      <div className="grid max-w-xl grid-cols-2 gap-3 opacity-85">
        <div className="rounded-xl border bg-card p-4">
          <div className="text-sm font-medium text-foreground">工作区背景卡片 A</div>
          <p className="mt-1 text-xs text-muted-foreground">
            用于验证 Dialog 的毛玻璃材质（dialog-glass）与半透明遮罩（dialog-backdrop）。
          </p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <div className="text-sm font-medium text-foreground">工作区背景卡片 B</div>
          <p className="mt-1 text-xs text-muted-foreground">
            背景文字在毛玻璃与模糊遮罩下保持层次分明，无视觉割裂。
          </p>
        </div>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogPopup>
          <DialogHeader>
            <DialogTitle>创建新的工作区视图</DialogTitle>
            <DialogDescription>
              为当前仓库保存筛选条件与排序规则，方便团队日常巡检 Pull Request。
            </DialogDescription>
          </DialogHeader>
          <DialogPanel>
            <div className="flex flex-col gap-2">
              <Label htmlFor="view-name">视图名称</Label>
              <Input id="view-name" defaultValue="待我评审 · 高优先级" />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="view-query">筛选表达式</Label>
              <Input
                id="view-query"
                defaultValue="is:open review-requested:@me sort:updated-desc"
              />
            </div>
            <Alert variant="info" size="compact">
              <Info />
              <AlertTitle>本地即时生效</AlertTitle>
              <AlertDescription>视图配置会随当前工作区一起保存并立即可用。</AlertDescription>
            </Alert>
          </DialogPanel>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>取消</DialogClose>
            <DialogAction variant="default" onClick={() => setOpen(false)}>
              保存视图
            </DialogAction>
          </DialogFooter>
        </DialogPopup>
      </Dialog>
    </div>
  );
}

export const DialogShowcase: Story = {
  render: () => <DialogDemo />,
};

function AlertDialogDemo() {
  const [open, setOpen] = useState(true);
  return (
    <div className="flex min-h-140 items-center justify-center bg-background p-8">
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除该工作树分支？</AlertDialogTitle>
            <AlertDialogDescription>
              分支 codex/t3-parity-alignment 中仍有 2 个未提交的暂存变更。删除后将无法通过界面恢复
              工作树目录与未推送的本地提交。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="outline" />}>保留分支</AlertDialogClose>
            <Button variant="destructive" onClick={() => setOpen(false)}>
              确认删除
            </Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    </div>
  );
}

export const AlertDialogShowcase: Story = {
  render: () => <AlertDialogDemo />,
};

function SheetDemo() {
  const [open, setOpen] = useState(true);
  return (
    <div className="flex min-h-140 items-center justify-start bg-background p-8">
      <div className="max-w-md space-y-2">
        <div className="text-sm font-medium text-foreground">主工作区内容</div>
        <p className="text-xs text-muted-foreground">
          右侧 Inset Sheet 抽屉用于展示上下文配置、检查日志或分支详情。
        </p>
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          重新打开抽屉
        </Button>
      </div>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetPopup side="right" variant="inset">
          <SheetHeader>
            <SheetTitle>审查器偏好设置</SheetTitle>
            <SheetDescription>自定义代码差异视图、快捷键提示与通知范围。</SheetDescription>
          </SheetHeader>
          <div className="flex flex-1 flex-col gap-4 px-6 pb-6">
            <div className="flex flex-col gap-2">
              <Label htmlFor="sheet-branch">默认基准分支</Label>
              <Input id="sheet-branch" defaultValue="origin/main" />
            </div>
            <Alert variant="warning" size="compact">
              <TriangleAlert />
              <AlertTitle>仅影响当前桌面端</AlertTitle>
              <AlertDescription>修改后无需重启会话，下一轮差异渲染立即生效。</AlertDescription>
            </Alert>
            <div className="mt-auto flex justify-end gap-2 border-t pt-4">
              <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
                关闭
              </Button>
              <Button size="sm" onClick={() => setOpen(false)}>
                应用设置
              </Button>
            </div>
          </div>
        </SheetPopup>
      </Sheet>
    </div>
  );
}

export const SheetShowcase: Story = {
  render: () => <SheetDemo />,
};

function PopoverAndTooltipDemo() {
  return (
    <TooltipProvider delay={0}>
      <SharedTooltipProvider>
        <div className="grid min-h-140 grid-cols-1 items-start gap-12 bg-background p-10 md:grid-cols-[22rem_1fr]">
          <div className="flex items-start">
            <Popover defaultOpen>
              <PopoverTrigger render={<Button variant="outline" />}>
                <Settings />
                工作区过滤设置
              </PopoverTrigger>
              <PopoverPopup align="start" width="md">
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <PopoverTitle>快速筛选面板</PopoverTitle>
                    <Badge variant="outline" size="sm">
                      dropdown-glass
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    使用 PopoverPopup 的默认宽度与内边距，展示高对比度表单与操作按钮。
                  </p>
                  <Input
                    aria-label="筛选条件"
                    size="sm"
                    defaultValue="author:chovy status:success"
                  />
                  <div className="flex justify-end gap-2">
                    <PopoverClose render={<Button size="xs" variant="ghost" />}>取消</PopoverClose>
                    <PopoverClose render={<Button size="xs" />}>应用筛选</PopoverClose>
                  </div>
                </div>
              </PopoverPopup>
            </Popover>
          </div>

          <div className="grid grid-cols-2 place-items-center gap-x-16 gap-y-24 pt-12">
            <Tooltip open>
              <TooltipTrigger render={<Button variant="outline" size="sm" />}>
                默认提示
              </TooltipTrigger>
              <TooltipPopup side="top" variant="default">
                标准 Tooltip（default）
              </TooltipPopup>
            </Tooltip>

            <Tooltip open>
              <TooltipTrigger render={<Button variant="outline" size="sm" />}>
                毛玻璃提示
              </TooltipTrigger>
              <TooltipPopup side="top" variant="glass">
                毛玻璃 Tooltip（glass）
              </TooltipPopup>
            </Tooltip>

            <Tooltip open>
              <TooltipTrigger render={<Button variant="outline" size="sm" />}>
                代码提示
              </TooltipTrigger>
              <TooltipPopup side="bottom" variant="code">
                pnpm --filter @batonai/ui test
              </TooltipPopup>
            </Tooltip>

            <Tooltip open>
              <TooltipTrigger render={<Button variant="outline" size="sm" />}>
                路径提示
              </TooltipTrigger>
              <TooltipPopup side="bottom" variant="path">
                /packages/ui/src/components/tooltip/tooltip-popup.tsx
              </TooltipPopup>
            </Tooltip>

            <div className="col-span-2 pt-2">
              <SharedTooltipTrigger label="共享提示（SharedTooltipTrigger）" side="top">
                <Button variant="secondary" size="sm">
                  <Sparkles />
                  共享提示触发器
                </Button>
              </SharedTooltipTrigger>
            </div>
          </div>
        </div>
      </SharedTooltipProvider>
    </TooltipProvider>
  );
}

export const PopoverAndTooltipShowcase: Story = {
  render: () => <PopoverAndTooltipDemo />,
};

function MenuDemo() {
  const [search, setSearch] = useState('');
  const [showDiff, setShowDiff] = useState(true);
  const [autoFollow, setAutoFollow] = useState(true);
  const [sortBy, setSortBy] = useState('updated');

  return (
    <div className="flex min-h-140 items-start justify-between gap-8 bg-background p-10">
      <Menu defaultOpen>
        <MenuTrigger render={<Button variant="outline" />}>
          <Settings />
          会话操作菜单
        </MenuTrigger>
        <MenuPopup align="start" className="w-64">
          <MenuGroup>
            <MenuGroupLabel>常用操作</MenuGroupLabel>
            <MenuItem>
              <Pencil />
              重命名会话
              <MenuShortcut>⌘R</MenuShortcut>
            </MenuItem>
            <MenuItem>
              <Pin />
              置顶到工作区
              <MenuItemDetail>3/5</MenuItemDetail>
            </MenuItem>
            <MenuSub defaultOpen>
              <MenuSubTrigger>
                <GitBranch />
                切换分支操作
              </MenuSubTrigger>
              <MenuSubPopup>
                <MenuItem>
                  <Copy />
                  复制分支名
                  <MenuShortcut>⌘⇧C</MenuShortcut>
                </MenuItem>
                <MenuItem>
                  <Plus />
                  基于当前分支新建
                </MenuItem>
              </MenuSubPopup>
            </MenuSub>
          </MenuGroup>
          <MenuSeparator />
          <MenuGroup>
            <MenuGroupLabel>显示选项</MenuGroupLabel>
            <MenuCheckboxItem checked={showDiff} onCheckedChange={setShowDiff}>
              显示内联差异
            </MenuCheckboxItem>
            <MenuCheckboxItem variant="switch" checked={autoFollow} onCheckedChange={setAutoFollow}>
              自动跟随滚动
            </MenuCheckboxItem>
          </MenuGroup>
          <MenuSeparator />
          <MenuGroup>
            <MenuGroupLabel>排序方式</MenuGroupLabel>
            <MenuRadioGroup value={sortBy} onValueChange={setSortBy}>
              <MenuRadioItem value="updated">
                <span className="flex items-center justify-between gap-2">
                  <span>最近更新</span>
                  <MenuRadioItemIndicator />
                </span>
              </MenuRadioItem>
              <MenuRadioItem value="created">
                <span className="flex items-center justify-between gap-2">
                  <span>创建时间</span>
                  <MenuRadioItemIndicator />
                </span>
              </MenuRadioItem>
            </MenuRadioGroup>
          </MenuGroup>
          <MenuSeparator />
          <MenuItem variant="destructive">
            <Trash2 />
            删除会话
            <MenuShortcut>⌘⌫</MenuShortcut>
          </MenuItem>
        </MenuPopup>
      </Menu>
      <div className="w-64 rounded-lg dropdown-glass p-1 shadow-md">
        <MenuSearchInput
          aria-label="筛选菜单项"
          placeholder="筛选操作…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
    </div>
  );
}

export const MenuShowcase: Story = {
  render: () => <MenuDemo />,
};

function SelectDemo() {
  const [value, setValue] = useState<string | null>('codex/t3-parity-alignment');
  return (
    <div className="flex min-h-120 items-start gap-8 bg-background p-10">
      <div className="w-72 space-y-2">
        <Label>目标分支（Select）</Label>
        <Select value={value} onValueChange={setValue} defaultOpen>
          <SelectTrigger aria-label="目标分支">
            <SelectValue placeholder="选择一个分支…" />
          </SelectTrigger>
          <SelectPopup alignItemWithTrigger={false}>
            <SelectGroup>
              <SelectGroupLabel>常用分支</SelectGroupLabel>
              <SelectItem value="main">main</SelectItem>
              <SelectItem value="codex/t3-parity-alignment">codex/t3-parity-alignment</SelectItem>
            </SelectGroup>
            <SelectSeparator />
            <SelectGroup>
              <SelectGroupLabel>特性分支</SelectGroupLabel>
              <SelectItem value="feat/pr-review-drawer">feat/pr-review-drawer</SelectItem>
              <SelectItem value="fix/alert-slot-detection">fix/alert-slot-detection</SelectItem>
              <SelectItem value="archived-branch" disabled>
                archived-branch（已归档）
              </SelectItem>
            </SelectGroup>
          </SelectPopup>
        </Select>
      </div>
    </div>
  );
}

export const SelectShowcase: Story = {
  render: () => <SelectDemo />,
};

function ComboboxDemo() {
  const [selected, setSelected] = useState<BranchOption | null>(BRANCH_OPTIONS[1] ?? null);
  return (
    <div className="flex min-h-120 items-start bg-background p-10">
      <div className="w-80 space-y-2">
        <Label>可搜索分支选择器（Combobox）</Label>
        <Combobox
          items={BRANCH_OPTIONS}
          value={selected}
          onValueChange={setSelected}
          itemToStringLabel={(item) => item.label}
          defaultOpen
        >
          <ComboboxTrigger
            aria-label="选择分支"
            render={<Button variant="outline" className="w-full justify-between" />}
          >
            <span className="flex items-center gap-2 truncate">
              <GitBranch className="size-4 text-muted-foreground" />
              <span className="truncate">{selected?.label ?? '选择分支'}</span>
            </span>
            <Search className="size-3.5 text-muted-foreground" />
          </ComboboxTrigger>
          <ComboboxPopup aria-label="分支列表">
            <ComboboxSearchInput placeholder="搜索分支名称…" />
            <ComboboxEmpty>未找到匹配的分支</ComboboxEmpty>
            <ComboboxList>
              {(item: BranchOption) => (
                <ComboboxItem key={item.value} value={item}>
                  <GitBranch className="size-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{item.detail}</span>
                </ComboboxItem>
              )}
            </ComboboxList>
          </ComboboxPopup>
        </Combobox>
      </div>
    </div>
  );
}

export const ComboboxShowcase: Story = {
  render: () => <ComboboxDemo />,
};

export const AlertsAndEmptyShowcase: Story = {
  render: () => (
    <div className="grid max-w-5xl grid-cols-1 gap-6 bg-background p-8 lg:grid-cols-2">
      <div className="flex flex-col gap-3">
        <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Alert 标准表面（含图标 / 标题 / 描述 / 操作槽位）
        </div>
        <Alert>
          <Info />
          <AlertTitle>默认提示</AlertTitle>
          <AlertDescription>所有核心浮层原语已完成 T3 Code 1:1 对齐校验。</AlertDescription>
          <AlertAction>
            <Button size="xs" variant="outline">
              查看详情
            </Button>
          </AlertAction>
        </Alert>
        <Alert variant="info">
          <Info />
          <AlertTitle>发现 3 个新提交</AlertTitle>
          <AlertDescription>远端分支已更新，点击刷新同步最新差异。</AlertDescription>
          <AlertAction>
            <Button size="xs" variant="outline">
              刷新
            </Button>
          </AlertAction>
        </Alert>
        <Alert variant="success">
          <CircleCheck />
          <AlertTitle>检查全部通过</AlertTitle>
          <AlertDescription>类型检查、单元测试与视觉对比均无异常。</AlertDescription>
        </Alert>
        <Alert variant="warning">
          <TriangleAlert />
          <AlertTitle>存在未提交的本地修改</AlertTitle>
          <AlertDescription>切换工作树前建议先暂存当前变更。</AlertDescription>
          <AlertAction>
            <Button size="xs" variant="outline">
              暂存
            </Button>
          </AlertAction>
        </Alert>
        <Alert variant="error">
          <CircleAlert />
          <AlertTitle>推送被远端拒绝</AlertTitle>
          <AlertDescription>远端包含本地缺失的新提交，请先执行 rebase。</AlertDescription>
          <AlertAction>
            <Button size="xs" variant="destructive-outline">
              重试
            </Button>
          </AlertAction>
        </Alert>
      </div>

      <div className="flex flex-col gap-3">
        <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Alert 毛玻璃表面（alert-glass）与 Empty 状态
        </div>
        <div className="flex flex-col gap-2.5 rounded-xl border bg-muted/40 p-3">
          <Alert variant="info" surface="glass" size="compact">
            <Info />
            <AlertTitle>Glass Info</AlertTitle>
            <AlertDescription>毛玻璃信息横幅，支持半透明背景穿透。</AlertDescription>
          </Alert>
          <Alert variant="success" surface="glass" size="compact">
            <CircleCheck />
            <AlertTitle>Glass Success</AlertTitle>
            <AlertDescription>构建产物已校验并准备就绪。</AlertDescription>
          </Alert>
          <Alert variant="warning" surface="glass" size="compact">
            <TriangleAlert />
            <AlertTitle>Glass Warning</AlertTitle>
            <AlertDescription>当前工作区连接延迟偏高，正在重连。</AlertDescription>
          </Alert>
          <Alert variant="error" surface="glass" size="compact">
            <CircleAlert />
            <AlertTitle>Glass Error</AlertTitle>
            <AlertDescription>凭证已过期，请重新授权 GitHub 账号。</AlertDescription>
          </Alert>
        </div>

        <div className="rounded-xl border bg-card">
          <Empty size="compact">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <FolderGit2 />
              </EmptyMedia>
              <EmptyTitle>暂无打开的变更审查</EmptyTitle>
              <EmptyDescription>
                选择一个仓库或新建分支会话，即可在此查看完整的差异与评审讨论。
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button size="sm">
                <Plus />
                新建评审任务
              </Button>
            </EmptyContent>
          </Empty>
        </div>
      </div>
    </div>
  ),
};

function ToastAndScrollAreaDemo() {
  const anchorButtonRef = useRef<HTMLButtonElement>(null);
  const [sectionOpen, setSectionOpen] = useState(true);

  useEffect(() => {
    const ids: string[] = [];
    ids.push(
      toastManager.add({
        type: 'success',
        title: '变更已同步至工作区',
        description: '已完成 4 个浮层原语与菜单样式的对齐校验。',
        timeout: 0,
      }),
    );
    ids.push(
      toastManager.add({
        type: 'warning',
        title: '检测到未保存的草稿',
        description: '切换分支前建议先提交或暂存。',
        timeout: 0,
        actionProps: {
          children: '立即暂存',
        },
        data: {
          actionVariant: 'outline',
        },
      }),
    );
    ids.push(
      toastManager.add({
        type: 'error',
        title: '远端拉取失败',
        description: 'fatal: could not read Username for https://github.com',
        timeout: 0,
        data: {
          expandableDetails:
            'git fetch origin codex/t3-parity-alignment\nexit status 128\nauthentication required',
        },
      }),
    );
    const anchoredId = anchorButtonRef.current
      ? anchoredToastManager.add({
          type: 'success',
          title: '已复制分支名',
          timeout: 0,
          positionerProps: { anchor: anchorButtonRef.current, side: 'top' },
        })
      : null;

    return () => {
      for (const id of ids) {
        toastManager.close(id);
      }
      if (anchoredId) {
        anchoredToastManager.close(anchoredId);
      }
    };
  }, []);

  return (
    <ToastProvider position="top-right">
      <AnchoredToastProvider>
        <div className="flex min-h-140 flex-col gap-6 bg-background p-8">
          <div className="flex items-center gap-3 pt-6">
            <Button ref={anchorButtonRef} variant="outline" size="sm">
              <Copy />
              锚点复制按钮
            </Button>
            <span className="text-xs text-muted-foreground">
              上方显示 AnchoredToast，右上角展示堆叠的 Toast 通知队列。
            </span>
          </div>

          <div className="grid max-w-xl grid-cols-1 gap-4">
            <div className="rounded-xl border bg-card p-3">
              <Collapsible open={sectionOpen} onOpenChange={setSectionOpen}>
                <CollapsibleTrigger
                  render={
                    <CollapsibleSectionHeader
                      expanded={sectionOpen}
                      tone="emphasized"
                      accessory={<Badge size="sm">18</Badge>}
                    >
                      滚动渐变区域（ScrollArea scrollFade）
                    </CollapsibleSectionHeader>
                  }
                />
                <CollapsiblePanel>
                  <ScrollArea className="mt-2 h-60 rounded-lg border bg-background" scrollFade>
                    <div className="divide-y divide-border/60 px-3 py-1">
                      {SCROLL_ROWS.map((row) => (
                        <div
                          key={row.id}
                          className="flex items-center justify-between gap-3 py-2 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <code className="shrink-0 font-mono text-muted-foreground">
                              {row.sha}
                            </code>
                            <span className="truncate text-foreground">{row.message}</span>
                          </div>
                          <span className="shrink-0 text-muted-foreground tabular-nums">
                            {row.time}
                          </span>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </CollapsiblePanel>
              </Collapsible>
            </div>
          </div>
        </div>
      </AnchoredToastProvider>
    </ToastProvider>
  );
}

export const ToastAndScrollAreaShowcase: Story = {
  render: () => <ToastAndScrollAreaDemo />,
};
