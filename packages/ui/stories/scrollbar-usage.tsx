import {
  Button,
  Dialog,
  Table,
  TableCell,
  TableHead,
  TableRow,
  TimePicker,
} from '@batonai/ui/components';
import { useState } from 'react';

const columns = ['构建产物', '运行分支', '构建环境', '完成时间'];
const artifacts = [
  ['desktop-macos-arm64.dmg', 'main', 'macOS arm64', '2026-11-24 10:02'],
  ['desktop-windows-x64.zip', 'main', 'Windows x64', '2026-11-24 10:04'],
];
const checks = [
  '工作区配置',
  '依赖版本',
  '接口类型',
  '模块边界',
  '单元测试',
  '渲染进程',
  '主进程',
  '安装包',
  '签名状态',
  '发布清单',
  '更新配置',
  '产物校验',
];

export function ScrollbarUsage() {
  const [time, setTime] = useState<string | undefined>('09:30');
  const [open, setOpen] = useState(false);

  return (
    <section className="component-preview-group" aria-labelledby="scrollbar-usage-heading">
      <h2 id="scrollbar-usage-heading">使用示例</h2>
      <div className="component-preview-context">
        <article className="component-preview-frame component-preview-sample content-start">
          <h3>宽表格</h3>
          <p className="text-caption text-muted-foreground">
            横向移动表格查看构建分支、环境和完成时间。
          </p>
          <div className="max-w-80">
            <Table aria-label="构建产物">
              <thead>
                <tr>
                  {columns.map((column) => (
                    <TableHead key={column}>{column}</TableHead>
                  ))}
                </tr>
              </thead>
              <tbody>
                {artifacts.map((artifact) => (
                  <TableRow key={artifact[0]}>
                    {artifact.map((value) => (
                      <TableCell key={value}>
                        <span className="whitespace-nowrap">{value}</span>
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </tbody>
            </Table>
          </div>
        </article>

        <article className="component-preview-frame component-preview-sample content-start">
          <h3>浮层选项</h3>
          <p className="text-caption text-muted-foreground">
            小时和分钟各自滚动，滚到末端时页面留在原位。
          </p>
          <div className="justify-self-start">
            <TimePicker
              label="选择时间"
              aria-label={time ? `选择时间 ${time}` : '选择时间'}
              value={time}
              onValueChange={setTime}
              clearable
            />
          </div>
        </article>

        <article className="component-preview-frame component-preview-sample content-start">
          <h3>弹窗正文</h3>
          <p className="text-caption text-muted-foreground">
            短窗口中滚动记录，标题和底部操作保持可见。
          </p>
          <div className="justify-self-start">
            <Dialog
              title="构建检查记录"
              trigger={<Button variant="outline">查看检查记录</Button>}
              open={open}
              onOpenChange={setOpen}
              footer={
                <Button variant="outline" onClick={() => setOpen(false)}>
                  关闭记录
                </Button>
              }
            >
              <ul className="divide-y divide-border">
                {checks.map((check) => (
                  <li key={check} className="flex justify-between gap-3 py-2.5 text-label">
                    {check}
                    <span className="text-muted-foreground">已通过</span>
                  </li>
                ))}
              </ul>
            </Dialog>
          </div>
        </article>
      </div>
    </section>
  );
}
