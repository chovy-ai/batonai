import {
  Badge,
  Collapsible,
  Resizable,
  ResizableHandle,
  ResizablePanel,
  ScrollArea,
  Separator,
  Table,
  TableCell,
  TableHead,
  TableRow,
} from '@batonai/ui/components';
import type { ReactNode } from 'react';

const buildPath = 'apps/desktop/dist/releases/production/arm64/desktop-universal-with-symbols.dmg';
const metrics = [
  ['渲染进程', '预览', '128 MB', '12 秒'],
  ['渲染进程', '生产', '113 MB', '16 秒'],
  ['主进程', '预览', '71 MB', '8 秒'],
  ['主进程', '生产', '62 MB', '9 秒'],
  ['本地服务', '生产', '25 MB', '4 秒'],
  ['安装包', '生产', '212 MB', '34 秒'],
] as const;

function MatrixRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <TableRow>
      <TableHead scope="row">{label}</TableHead>
      <TableCell>
        <div className="min-w-32 py-2">{children}</div>
      </TableCell>
    </TableRow>
  );
}

export function DesktopLayoutMatrix() {
  return (
    <Table aria-label="桌面布局状态对照">
      <thead>
        <TableRow>
          <TableHead>用法</TableHead>
          <TableHead>示例</TableHead>
        </TableRow>
      </thead>
      <tbody>
        <MatrixRow label="上下分栏">
          <div className="h-28 max-w-96 overflow-hidden rounded-md border border-border bg-card">
            <Resizable orientation="vertical">
              <ResizablePanel defaultSize="50%" minSize="30%" maxSize="70%">
                <p className="p-2 text-caption">构建摘要</p>
              </ResizablePanel>
              <ResizableHandle label="调整上下分栏" />
              <ResizablePanel minSize="30%">
                <p className="p-2 text-caption">命令输出</p>
              </ResizablePanel>
            </Resizable>
          </div>
        </MatrixRow>
        <MatrixRow label="锁定分栏">
          <div className="h-14 max-w-96 overflow-hidden rounded-md border border-border bg-card">
            <Resizable orientation="horizontal">
              <ResizablePanel defaultSize="50%">
                <p className="p-2 text-caption">原始配置</p>
              </ResizablePanel>
              <ResizableHandle label="锁定配置对比宽度" disabled />
              <ResizablePanel>
                <p className="p-2 text-caption">当前配置</p>
              </ResizablePanel>
            </Resizable>
          </div>
        </MatrixRow>
        <MatrixRow label="折叠">
          <div className="max-w-96">
            <Collapsible title="环境变量">
              <p>NODE_ENV=production</p>
            </Collapsible>
          </div>
        </MatrixRow>
        <MatrixRow label="展开">
          <div className="max-w-96">
            <Collapsible
              title="依赖检查"
              defaultOpen
              summary={<Badge variant="success">通过</Badge>}
            >
              <p>锁文件与工作区依赖一致。</p>
            </Collapsible>
          </div>
        </MatrixRow>
        <MatrixRow label="禁止展开">
          <div className="max-w-96">
            <Collapsible
              title="签名详情"
              disabled
              summary={<Badge variant="secondary">未签名</Badge>}
            >
              <p>签名证书与校验结果。</p>
            </Collapsible>
          </div>
        </MatrixRow>
        <MatrixRow label="内容未溢出">
          <div className="h-12 max-w-96 overflow-hidden rounded-md border border-border bg-card">
            <ScrollArea label="构建摘要">
              <p className="p-2 text-label">构建成功</p>
            </ScrollArea>
          </div>
        </MatrixRow>
        <MatrixRow label="横向滚动">
          <div className="h-12 w-full max-w-96 min-w-0 overflow-hidden rounded-md border border-border bg-card [contain:inline-size]">
            <ScrollArea label="安装包路径" direction="horizontal">
              <p className="w-max p-2 pr-4 font-mono text-caption">{buildPath}</p>
            </ScrollArea>
          </div>
        </MatrixRow>
        <MatrixRow label="双向滚动">
          <div className="h-24 w-full max-w-96 min-w-0 overflow-hidden rounded-md border border-border bg-card [contain:inline-size]">
            <ScrollArea label="构建指标" direction="both" behavior="always" track="muted">
              <table className="min-w-108 border-collapse text-left text-caption">
                <thead>
                  <tr>
                    {['目标', '模式', '产物大小', '耗时'].map((label) => (
                      <th key={label} scope="col" className="px-2 py-1.5 font-medium">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {metrics.map(([target, mode, size, duration]) => (
                    <tr key={`${target}-${mode}`} className="border-t border-border">
                      <td className="px-2 py-1">{target}</td>
                      <td className="px-2 py-1">{mode}</td>
                      <td className="px-2 py-1">{size}</td>
                      <td className="px-2 py-1">{duration}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollArea>
          </div>
        </MatrixRow>
        <MatrixRow label="静态分隔">
          <div className="grid max-w-96 gap-2 rounded-md border border-border bg-card p-2 text-label">
            <p>构建环境</p>
            <Separator decorative={false} aria-label="构建环境与版本信息" />
            <div className="flex h-5 items-center gap-2">
              <span>Node.js 24</span>
              <Separator orientation="vertical" />
              <span>pnpm 10</span>
            </div>
          </div>
        </MatrixRow>
      </tbody>
    </Table>
  );
}
