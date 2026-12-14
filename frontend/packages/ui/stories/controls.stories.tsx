import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Checkbox,
  CheckboxMark,
  Group,
  GroupSeparator,
  Input,
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  Kbd,
  KbdGroup,
  Label,
  Link,
  MiddleTruncate,
  NumberField,
  NumberFieldDecrement,
  NumberFieldGroup,
  NumberFieldIncrement,
  NumberFieldInput,
  Radio,
  RadioGroup,
  Separator,
  Switch,
  Textarea,
  Toggle,
  ToggleGroup,
  ToggleGroupItem,
} from '@batonai/ui/components';
import { Columns2, Copy, GitBranch, Search, Send, Sparkles, X } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { CSSProperties } from 'react';

const meta = { title: 'Controls/Overview' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const primaryLabelStyle = { '--label': 'var(--baton-primary)' } as CSSProperties;
const successLabelStyle = { '--label': 'var(--baton-success)' } as CSSProperties;

export const BasicControls: Story = {
  render: () => (
    <div className="flex max-w-md flex-col gap-4 p-4">
      <Alert>
        <AlertTitle>本地服务已连接</AlertTitle>
        <AlertDescription>所有基础控件已同步至新主题体系。</AlertDescription>
      </Alert>
      <div className="flex items-center gap-2">
        <Badge>运行中</Badge>
        <Badge variant="outline">等待处理</Badge>
        <Kbd>⌘K</Kbd>
      </div>
      <Separator />
      <div className="flex flex-col gap-2">
        <Label htmlFor="story-input">对话标题</Label>
        <Input id="story-input" placeholder="输入标题…" />
        <Textarea placeholder="输入内容…" rows={3} />
      </div>
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2 text-sm">
          <Checkbox id="story-notify" defaultChecked />
          <Label htmlFor="story-notify">启用通知</Label>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Switch id="story-follow" defaultChecked />
          <Label htmlFor="story-follow">自动跟随滚动</Label>
        </div>
      </div>
    </div>
  ),
};

export const BadgesAndKbd: Story = {
  render: () => (
    <div className="flex max-w-xl flex-col gap-5 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge>默认</Badge>
        <Badge variant="secondary">次要</Badge>
        <Badge variant="outline">描边</Badge>
        <Badge variant="info">信息</Badge>
        <Badge variant="success">成功</Badge>
        <Badge variant="warning">警告</Badge>
        <Badge variant="error">错误</Badge>
        <Badge variant="destructive">危险</Badge>
        <Badge variant="label" style={primaryLabelStyle}>
          主色标签
        </Badge>
        <Badge variant="label" style={successLabelStyle}>
          通过标签
        </Badge>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge size="sm" variant="outline">
          小号
        </Badge>
        <Badge size="default" variant="outline">
          默认
        </Badge>
        <Badge size="lg" variant="outline">
          大号
        </Badge>
        <Badge size="control" variant="outline">
          <GitBranch />
          控件等高
        </Badge>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Kbd>⌘K</Kbd>
        <Kbd variant="outline">Esc</Kbd>
        <KbdGroup>
          <Kbd variant="outline">⌘</Kbd>
          <Kbd variant="outline">Shift</Kbd>
          <Kbd variant="outline">P</Kbd>
        </KbdGroup>
        <Link href="#u02-demo">查看完整规范</Link>
      </div>
      <div className="flex w-60 flex-col gap-2 rounded-lg border border-border p-3 text-sm">
        <MiddleTruncate value="packages/ui/src/components/middle-truncate/middle-truncate.tsx" />
        <MiddleTruncate
          variant="cap-aligned"
          value="feature/t3-parity-alignment-branch-name-long"
        />
        <MiddleTruncate value="مرحبا بالعالم من واجهة برمجة التطبيقات الطويلة جدا" />
      </div>
    </div>
  ),
};

export const FormInputsAndGroups: Story = {
  render: () => (
    <div className="flex max-w-xl flex-col gap-5 p-4">
      <div className="grid grid-cols-2 gap-3">
        <Input size="sm" placeholder="小号输入框…" />
        <Input size="compact" placeholder="紧凑输入框…" />
        <Input placeholder="默认输入框…" />
        <Input size="lg" placeholder="大号输入框…" />
        <Input font="mono" defaultValue="71f66999e" aria-label="提交哈希" />
        <Input aria-invalid="true" defaultValue="格式无效" aria-label="无效输入" />
        <Input disabled defaultValue="禁用状态" aria-label="禁用输入" />
      </div>
      <div className="grid grid-cols-3 gap-3">
        <NumberField size="sm" defaultValue={2}>
          <NumberFieldGroup>
            <NumberFieldDecrement />
            <NumberFieldInput aria-label="小号数值" />
            <NumberFieldIncrement />
          </NumberFieldGroup>
        </NumberField>
        <NumberField defaultValue={12}>
          <NumberFieldGroup>
            <NumberFieldDecrement />
            <NumberFieldInput aria-label="默认数值" />
            <NumberFieldIncrement />
          </NumberFieldGroup>
        </NumberField>
        <NumberField size="lg" defaultValue={24} disabled>
          <NumberFieldGroup>
            <NumberFieldDecrement />
            <NumberFieldInput aria-label="禁用数值" />
            <NumberFieldIncrement />
          </NumberFieldGroup>
        </NumberField>
      </div>
      <div className="flex flex-col gap-3">
        <InputGroup>
          <InputGroupAddon align="inline-start">
            <Search />
          </InputGroupAddon>
          <InputGroupInput placeholder="搜索文件或符号…" />
          <InputGroupAddon align="inline-end">
            <Kbd>⌘F</Kbd>
          </InputGroupAddon>
        </InputGroup>
        <InputGroup variant="popover">
          <InputGroupInput placeholder="浮层胶囊输入…" />
          <InputGroupAddon align="inline-end" inset="pill">
            <Button variant="ghost" size="icon-xs" aria-label="清除输入">
              <X />
            </Button>
            <Button size="icon-xs" aria-label="发送消息">
              <Send />
            </Button>
          </InputGroupAddon>
        </InputGroup>
        <InputGroup variant="ghost">
          <InputGroupAddon align="inline-start">
            <Sparkles />
          </InputGroupAddon>
          <InputGroupInput placeholder="幽灵输入组…" />
        </InputGroup>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Group>
          <Button variant="outline" size="sm">
            <Copy />
            复制
          </Button>
          <GroupSeparator />
          <Button variant="outline" size="sm">
            分享
          </Button>
          <GroupSeparator />
          <Button variant="outline" size="sm">
            导出
          </Button>
        </Group>
        <Group orientation="vertical">
          <Button variant="outline" size="xs">
            上移
          </Button>
          <GroupSeparator orientation="horizontal" />
          <Button variant="outline" size="xs">
            下移
          </Button>
        </Group>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Textarea size="sm" rows={2} placeholder="小号多行文本…" />
        <Textarea
          aria-label="无效多行文本"
          aria-invalid="true"
          rows={2}
          defaultValue="超出长度限制"
        />
      </div>
    </div>
  ),
};

export const SelectionAndToggles: Story = {
  render: () => (
    <div className="flex max-w-xl flex-col gap-5 p-4">
      <div className="flex flex-wrap items-center gap-5">
        <div className="flex items-center gap-2 text-sm">
          <Switch id="sw-off" />
          <Label htmlFor="sw-off">关闭</Label>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Switch id="sw-on" defaultChecked />
          <Label htmlFor="sw-on">开启</Label>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Switch id="sw-mixed" mixed />
          <Label htmlFor="sw-mixed">混合态</Label>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Switch id="sw-sm" size="sm" defaultChecked />
          <Label htmlFor="sw-sm">小号开启</Label>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Switch id="sw-dis" defaultChecked disabled />
          <Label htmlFor="sw-dis">禁用</Label>
        </div>
      </div>
      <Separator />
      <div className="flex flex-wrap items-center gap-5">
        <div className="flex items-center gap-2 text-sm">
          <Checkbox id="cb-off" />
          <Label htmlFor="cb-off">未选中</Label>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Checkbox id="cb-on" defaultChecked />
          <Label htmlFor="cb-on">已选中</Label>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Checkbox id="cb-indet" indeterminate />
          <Label htmlFor="cb-indet">半选</Label>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Checkbox id="cb-contrast" variant="contrast" />
          <Label htmlFor="cb-contrast">高对比</Label>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <CheckboxMark checked />
          <span>标记态</span>
        </div>
      </div>
      <RadioGroup defaultValue="split" className="flex-row gap-5">
        <div className="flex items-center gap-2 text-sm">
          <Radio value="unified" id="rg-unified" />
          <Label htmlFor="rg-unified">统一视图</Label>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Radio value="split" id="rg-split" />
          <Label htmlFor="rg-split">分栏视图</Label>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Radio value="disabled" id="rg-disabled" disabled />
          <Label htmlFor="rg-disabled">禁用项</Label>
        </div>
      </RadioGroup>
      <Separator />
      <div className="flex flex-wrap items-center gap-2">
        <Toggle defaultPressed>默认切换</Toggle>
        <Toggle variant="outline" defaultPressed>
          <Columns2 />
          描边切换
        </Toggle>
        <Toggle variant="ghost" defaultPressed>
          幽灵切换
        </Toggle>
        <Toggle variant="pill" defaultPressed>
          胶囊切换
        </Toggle>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <ToggleGroup defaultValue={['preview']}>
          <ToggleGroupItem value="code">代码</ToggleGroupItem>
          <ToggleGroupItem value="preview">预览</ToggleGroupItem>
          <ToggleGroupItem value="diff">差异</ToggleGroupItem>
        </ToggleGroup>
        <div className="flex h-7 items-center gap-3">
          <Separator orientation="vertical" />
          <ToggleGroup variant="outline" defaultValue={['left']}>
            <ToggleGroupItem value="left">左侧</ToggleGroupItem>
            <ToggleGroupItem value="right">右侧</ToggleGroupItem>
          </ToggleGroup>
        </div>
      </div>
    </div>
  ),
};
