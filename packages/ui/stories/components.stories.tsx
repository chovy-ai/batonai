import {
  Badge,
  Button,
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Spinner,
  Textarea,
  Tooltip,
} from '@batonai/ui/components';
import { Plus, Settings } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { type ReactNode, useId } from 'react';
import { CatalogPage, CatalogPanel } from './catalog-layout';

const meta = { title: 'Components/Primitives', tags: ['catalog'] } satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

function ButtonExample({
  label,
  labelId,
  children,
}: {
  label: string;
  labelId?: string;
  children: ReactNode;
}) {
  return (
    <li className="grid justify-items-start gap-2">
      {children}
      <span id={labelId} className="text-caption text-muted-foreground">
        {label}
      </span>
    </li>
  );
}

function ButtonExamples() {
  const disabledReasonId = useId();
  return (
    <CatalogPanel title="按钮">
      <ul className="catalog-panel-flow grid grid-cols-2 gap-x-3 gap-y-4 @md:grid-cols-3 @4xl:grid-cols-6">
        <ButtonExample label="主要操作">
          <Button>
            <Plus aria-hidden="true" />
            创建任务
          </Button>
        </ButtonExample>
        <ButtonExample label="次要操作">
          <Button variant="secondary">保存草稿</Button>
        </ButtonExample>
        <ButtonExample label="描边">
          <Button variant="outline">取消</Button>
        </ButtonExample>
        <ButtonExample label="图标按钮">
          <Tooltip content="设置" side="right">
            <Button variant="ghost" size="icon" aria-label="设置">
              <Settings aria-hidden="true" />
            </Button>
          </Tooltip>
        </ButtonExample>
        <ButtonExample label="危险操作">
          <Button variant="destructive">删除任务</Button>
        </ButtonExample>
        <ButtonExample label="禁用 · 服务未连接" labelId={disabledReasonId}>
          <Button disabled aria-describedby={disabledReasonId}>
            提交任务
          </Button>
        </ButtonExample>
      </ul>
    </CatalogPanel>
  );
}

function FieldExamples() {
  const id = useId();
  return (
    <CatalogPanel title="输入控件">
      <div className="catalog-panel-flow grid gap-x-4 gap-y-3 @sm:grid-cols-2">
        <label htmlFor={`${id}-name`} className="grid content-start gap-1.5 text-label font-medium">
          任务名称
          <Input id={`${id}-name`} placeholder="例如，检查构建结果" />
        </label>
        <label
          htmlFor={`${id}-project`}
          className="grid content-start gap-1.5 text-label font-medium"
        >
          所属项目
          <Input id={`${id}-project`} defaultValue="本地工作区" disabled />
        </label>
        <div className="grid content-start gap-1.5 text-label font-medium">
          <label htmlFor={`${id}-label`}>标签</label>
          <Input
            id={`${id}-label`}
            aria-invalid="true"
            aria-describedby={`${id}-error`}
            defaultValue="项目/验收"
          />
          <span id={`${id}-error`} className="text-caption font-normal text-destructive">
            标签不能包含斜杠
          </span>
        </div>
        <label
          htmlFor={`${id}-notes`}
          className="grid content-start gap-1.5 text-label font-medium"
        >
          备注
          <Textarea id={`${id}-notes`} placeholder="例如，失败时保留日志" rows={2} />
        </label>
      </div>
    </CatalogPanel>
  );
}

function FeedbackExamples() {
  return (
    <CatalogPanel title="反馈与容器">
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] divide-y divide-divider border-t border-divider">
        <div className="col-span-full grid grid-cols-subgrid items-start gap-3 py-2">
          <dt className="pt-1 text-caption text-muted-foreground">徽标</dt>
          <dd className="flex flex-wrap items-center gap-2">
            <Badge>3 个任务</Badge>
            <Badge variant="secondary">排队中</Badge>
            <Badge variant="warning">等待你处理</Badge>
            <Badge variant="success">已完成</Badge>
            <Badge variant="destructive">失败</Badge>
            <Badge variant="outline">已停止</Badge>
          </dd>
        </div>
        <div className="col-span-full grid grid-cols-subgrid items-center gap-3 py-2">
          <dt className="text-caption text-muted-foreground">加载</dt>
          <dd>
            <p className="flex items-center gap-2 text-body text-muted-foreground" role="status">
              <Spinner />
              连接中…
            </p>
          </dd>
        </div>
        <div className="col-span-full grid grid-cols-subgrid items-start gap-3 pt-2">
          <dt className="pt-1 text-caption text-muted-foreground">卡片</dt>
          <dd>
            <Card>
              <CardHeader>
                <CardTitle>本地服务</CardTitle>
                <CardAction>
                  <Badge variant="success">已连接</Badge>
                </CardAction>
              </CardHeader>
              <CardContent className="text-label text-muted-foreground">版本 v0.1.0</CardContent>
            </Card>
          </dd>
        </div>
      </dl>
    </CatalogPanel>
  );
}

function ControlSizes() {
  const id = useId();
  return (
    <CatalogPanel title="控件尺寸">
      <div className="catalog-panel-flow grid gap-3 @xl:grid-cols-3">
        {(['sm', 'default', 'lg'] as const).map((size) => (
          <div key={size} className="grid content-start gap-1.5">
            <label
              htmlFor={`${id}-${size}`}
              className="flex min-h-5 items-center gap-2 text-caption text-muted-foreground"
            >
              {size}
              <Spinner size={size} />
            </label>
            <Input id={`${id}-${size}`} size={size} placeholder="例如，检查构建结果" />
          </div>
        ))}
      </div>
    </CatalogPanel>
  );
}

export const Overview: Story = {
  render: () => (
    <CatalogPage title="基础组件">
      <div className="grid w-full max-w-5xl gap-5">
        <ButtonExamples />
        <div className="grid items-start gap-5 @2xl:grid-cols-2">
          <div className="@container min-w-0">
            <FieldExamples />
          </div>
          <FeedbackExamples />
        </div>
        <ControlSizes />
      </div>
    </CatalogPage>
  ),
};
