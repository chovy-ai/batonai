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
} from '@batonai/ui/components';
import { Plus, Settings } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { type ReactNode, useId } from 'react';
import { CatalogPage, CatalogPanel } from './catalog-layout';

const meta = { title: 'Components/Primitives', tags: ['catalog'] } satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

function ButtonExample({ label, children }: { label: string; children: ReactNode }) {
  return (
    <li className="catalog-button-cell">
      {children}
      <span>{label}</span>
    </li>
  );
}

function FieldExamples() {
  const id = useId();
  return (
    <CatalogPanel title="输入控件">
      <div className="catalog-panel-body grid gap-x-4 gap-y-3 sm:grid-cols-2">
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
        <p className="text-caption text-muted-foreground sm:col-span-2">
          用 Tab 切换焦点。错误字段保留错误边框，并通过辅助文字说明原因。
        </p>
      </div>
    </CatalogPanel>
  );
}

function ControlSizes() {
  const id = useId();
  return (
    <CatalogPanel title="控件尺寸">
      <div className="catalog-panel-body grid gap-3 sm:grid-cols-3">
        {(['sm', 'default', 'lg'] as const).map((size) => (
          <div key={size} className="grid content-start gap-1.5">
            <label htmlFor={`${id}-${size}`} className="flex items-center gap-2 text-caption">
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
      <CatalogPanel title="按钮">
        <ul className="catalog-button-grid">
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
            <Button variant="ghost" size="icon" aria-label="设置">
              <Settings aria-hidden="true" />
            </Button>
          </ButtonExample>
          <ButtonExample label="危险操作">
            <Button variant="destructive">删除任务</Button>
          </ButtonExample>
          <ButtonExample label="禁用">
            <Button disabled>提交任务</Button>
          </ButtonExample>
        </ul>
      </CatalogPanel>
      <div className="catalog-panels">
        <FieldExamples />
        <CatalogPanel title="反馈与容器">
          <div className="catalog-panel-body">
            <dl className="catalog-feedback">
              <div>
                <dt>状态徽标</dt>
                <dd>
                  <Badge>3 个任务</Badge>
                  <Badge variant="secondary">排队中</Badge>
                  <Badge variant="warning">等待你处理</Badge>
                  <Badge variant="success">已完成</Badge>
                  <Badge variant="destructive">失败</Badge>
                  <Badge variant="outline">已停止</Badge>
                </dd>
              </div>
              <div>
                <dt>加载</dt>
                <dd>
                  <p
                    className="flex items-center gap-2 text-body text-muted-foreground"
                    role="status"
                  >
                    <Spinner />
                    连接中…
                  </p>
                </dd>
              </div>
              <div>
                <dt>信息卡片</dt>
                <dd className="[&>div]:w-full">
                  <Card>
                    <CardHeader>
                      <CardTitle>本地服务</CardTitle>
                      <CardAction>
                        <Badge variant="success">已连接</Badge>
                      </CardAction>
                    </CardHeader>
                    <CardContent className="text-label text-muted-foreground">
                      版本 v0.1.0
                    </CardContent>
                  </Card>
                </dd>
              </div>
            </dl>
          </div>
        </CatalogPanel>
      </div>
      <ControlSizes />
    </CatalogPage>
  ),
};
