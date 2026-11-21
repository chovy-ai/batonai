import {
  Alert,
  Badge,
  Button,
  Skeleton,
  Spinner,
  Table,
  TableCell,
  TableHead,
  TableRow,
  toast,
} from '@batonai/ui/components';
import { useState } from 'react';
import { CatalogPanel } from './catalog-layout';

const badges = [
  { variant: 'default', text: '3 个任务' },
  { variant: 'secondary', text: '排队中' },
  { variant: 'warning', text: '等待你处理' },
  { variant: 'success', text: '已完成' },
  { variant: 'destructive', text: '失败' },
  { variant: 'outline', text: '已停止' },
] as const;
const spinnerSizes = [
  { size: 'sm', label: '紧凑' },
  { size: 'default', label: '标准' },
  { size: 'lg', label: '宽松' },
] as const;
const skeletonShapes = [
  { shape: 'line', label: '文本行' },
  { shape: 'row', label: '列表行' },
  { shape: 'block', label: '内容块' },
  { shape: 'avatar', label: '头像' },
] as const;

function LoadFailureExample() {
  const [loaded, setLoaded] = useState(false);

  return (
    <>
      <p role="status" className={loaded ? 'py-3 text-label' : 'sr-only'}>
        {loaded && '构建产物已写入 dist/'}
      </p>
      {!loaded && (
        <Alert
          variant="destructive"
          title="无法加载构建日志"
          action={
            <Button size="sm" variant="outline" onClick={() => setLoaded(true)}>
              重试
            </Button>
          }
        >
          请求超时。
        </Alert>
      )}
    </>
  );
}

const feedbackStates = [
  {
    label: '信息',
    inline: <Alert title="运行日志保留 30 天" />,
    type: 'info',
    trigger: '模拟运行排队',
    title: '运行已加入队列',
    description: '有空闲执行位时会自动开始。',
  },
  {
    label: '成功',
    inline: <Alert variant="success" title="目标环境验证通过" />,
    type: 'success',
    trigger: '模拟复制成功',
    title: '已复制邀请链接',
    description: undefined,
  },
  {
    label: '警告',
    inline: (
      <Alert variant="warning" title="此构建记录为只读">
        请向工作区管理员申请编辑权限。
      </Alert>
    ),
    type: 'warning',
    trigger: '模拟部分成功',
    title: '部分成员未能邀请',
    description: '已发送 3 封邀请，2 个地址发送失败。',
  },
  {
    label: '错误',
    inline: <LoadFailureExample />,
    type: 'error',
    trigger: '模拟邀请失败',
    title: '未能发送邀请',
    description: '该邮箱已加入其他工作区。',
  },
] as const;

export function FeedbackStateMatrix() {
  return (
    <>
      <CatalogPanel title="提示块与通知">
        <div className="catalog-panel-body">
          <Table aria-label="提示块与通知状态">
            <thead>
              <TableRow>
                <TableHead>状态</TableHead>
                <TableHead>原位提示</TableHead>
                <TableHead>即时通知</TableHead>
              </TableRow>
            </thead>
            <tbody>
              {feedbackStates.map(({ label, inline, type, trigger, title, description }) => (
                <TableRow key={type}>
                  <TableHead scope="row">{label}</TableHead>
                  <TableCell>{inline}</TableCell>
                  <TableCell>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        toast[type](title, { id: 'feedback-notification', description })
                      }
                    >
                      {trigger}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </tbody>
          </Table>
        </div>
      </CatalogPanel>
      <CatalogPanel title="状态标签">
        <div className="catalog-panel-body">
          <Table aria-label="状态标签样式">
            <thead>
              <TableRow>
                {badges.map(({ variant }) => (
                  <TableHead key={variant}>
                    <code>{variant}</code>
                  </TableHead>
                ))}
              </TableRow>
            </thead>
            <tbody>
              <TableRow>
                {badges.map(({ variant, text }) => (
                  <TableCell key={variant}>
                    <Badge variant={variant}>{text}</Badge>
                  </TableCell>
                ))}
              </TableRow>
            </tbody>
          </Table>
        </div>
      </CatalogPanel>
      <CatalogPanel title="加载反馈">
        <div className="catalog-panel-body grid gap-4 @min-[42rem]:grid-cols-2">
          <Table aria-label="骨架形态">
            <thead>
              <TableRow>
                <TableHead>骨架形态</TableHead>
                <TableHead>样式</TableHead>
              </TableRow>
            </thead>
            <tbody>
              {skeletonShapes.map(({ shape, label }) => (
                <TableRow key={shape}>
                  <TableHead scope="row">{label}</TableHead>
                  <TableCell>
                    <Skeleton shape={shape} />
                  </TableCell>
                </TableRow>
              ))}
            </tbody>
          </Table>
          <Table aria-label="加载图标尺寸">
            <thead>
              <TableRow>
                <TableHead>加载图标</TableHead>
                <TableHead>样式</TableHead>
              </TableRow>
            </thead>
            <tbody>
              {spinnerSizes.map(({ size, label }) => (
                <TableRow key={size}>
                  <TableHead scope="row">{label}</TableHead>
                  <TableCell>
                    <Spinner size={size} aria-label="加载中" />
                  </TableCell>
                </TableRow>
              ))}
            </tbody>
          </Table>
        </div>
      </CatalogPanel>
    </>
  );
}
