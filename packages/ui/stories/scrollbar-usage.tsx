import {
  Button,
  Dialog,
  ScrollArea,
  Table,
  TableCell,
  TableHead,
  TableRow,
  TimePicker,
} from '@batonai/ui/components';
import { useState } from 'react';
import { CatalogPanel } from './catalog-layout';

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
    <CatalogPanel title="实际场景">
      <div className="catalog-panel-flow grid gap-4 @2xl:grid-cols-3">
        <article className="grid min-w-0 grid-cols-1 content-start gap-2">
          <h3 className="text-label font-medium">宽表格</h3>
          <div className="w-full max-w-80">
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

        <article className="grid min-w-0 content-start justify-items-start gap-2">
          <h3 className="text-label font-medium">浮层选项</h3>
          <div className="w-36">
            <TimePicker
              label="选择时间"
              aria-label={time ? `选择时间 ${time}` : '选择时间'}
              value={time}
              onValueChange={setTime}
              clearable
            />
          </div>
        </article>

        <article className="grid min-w-0 content-start justify-items-start gap-2">
          <h3 className="text-label font-medium">弹窗正文</h3>
          <Dialog
            title="构建检查记录"
            padding="none"
            trigger={<Button variant="outline">查看检查记录</Button>}
            open={open}
            onOpenChange={setOpen}
            footer={
              <Button variant="outline" onClick={() => setOpen(false)}>
                关闭记录
              </Button>
            }
          >
            <div className="grid min-h-0 grid-rows-[minmax(0,1fr)]">
              <ScrollArea label="检查记录" behavior="auto">
                <ul className="divide-y divide-border/70 px-5 py-2">
                  {checks.map((check) => (
                    <li key={check} className="flex justify-between gap-3 py-2.5 text-label">
                      {check}
                      <span className="text-muted-foreground">已通过</span>
                    </li>
                  ))}
                </ul>
              </ScrollArea>
            </div>
          </Dialog>
        </article>
      </div>
    </CatalogPanel>
  );
}
