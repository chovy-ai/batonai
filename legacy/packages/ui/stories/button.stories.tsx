import {
  Button,
  Spinner,
  Table,
  TableCell,
  TableHead,
  TableRow,
  Tooltip,
} from '@batonai/ui/components';
import { ArrowRight, Plus } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ButtonWorkbench } from './button-workbench';
import { CatalogPanel } from './catalog-layout';
import { usePreviewTokens } from './preview-tokens';

const meta = {
  title: 'Components/Button',
  tags: ['catalog'],
  parameters: { layout: 'fullscreen' },
} satisfies Meta;
export default meta;

const variants = [
  { id: 'default', title: '主要操作', action: '创建任务' },
  { id: 'outline', title: '次要操作', action: '取消' },
  { id: 'secondary', title: '辅助操作', action: '保存草稿' },
  { id: 'ghost', title: '工具操作', action: '更多操作' },
  { id: 'selected', title: '已选中', action: '仅看未完成' },
  { id: 'accent', title: '强调操作', action: '查看更新' },
  { id: 'destructive', title: '危险操作', action: '删除任务' },
  { id: 'link', title: '内联操作', action: '查看说明' },
] as const;

const sizes = [
  { size: 'xs', label: 'XS', iconSize: 'icon-xs', token: '--baton-control-height-xs' },
  { size: 'sm', label: 'S', iconSize: 'icon-sm', token: '--baton-control-height-sm' },
  { size: 'default', label: 'M', iconSize: 'icon', token: '--baton-control-height-md' },
  { size: 'lg', label: 'L', iconSize: 'icon-lg', token: '--baton-control-height-lg' },
] as const;
const sizeTokens = sizes.map(({ token }) => token);
const states = [
  { label: '默认', disabled: false, busy: false },
  { label: '禁用', disabled: true, busy: false },
  { label: '处理中', disabled: true, busy: true },
] as const;

function StateMatrix() {
  return (
    <Table aria-label="按钮状态预览">
      <thead>
        <TableRow>
          <TableHead>变体</TableHead>
          {states.map(({ label }) => (
            <TableHead key={label}>{label}</TableHead>
          ))}
        </TableRow>
      </thead>
      <tbody>
        {variants.map(({ id, title, action }) => (
          <TableRow key={id}>
            <TableHead scope="row">
              <span className="block text-foreground">{title}</span>
              <code className="text-caption">{id}</code>
            </TableHead>
            {states.map(({ label, disabled, busy }) => (
              <TableCell key={label}>
                <Button
                  variant={id}
                  size="sm"
                  aria-pressed={id === 'selected' || undefined}
                  disabled={disabled}
                  aria-busy={busy || undefined}
                >
                  {busy ? (
                    <>
                      <Spinner size="sm" />
                      <span className="max-sm:sr-only">处理中…</span>
                    </>
                  ) : (
                    action
                  )}
                </Button>
              </TableCell>
            ))}
          </TableRow>
        ))}
      </tbody>
    </Table>
  );
}

function SizeMatrix() {
  const { values } = usePreviewTokens(sizeTokens);

  return (
    <Table aria-label="按钮尺寸与图标">
      <thead>
        <TableRow>
          <TableHead scope="col">尺寸</TableHead>
          <TableHead scope="col">文字</TableHead>
          <TableHead scope="col">前置图标</TableHead>
          <TableHead scope="col">后置图标</TableHead>
          <TableHead scope="col">纯图标</TableHead>
        </TableRow>
      </thead>
      <tbody>
        {sizes.map(({ size, label, iconSize, token }) => (
          <TableRow key={size}>
            <TableHead scope="row">
              <span className="block text-foreground">{label}</span>
              <code className="text-caption">{values[token]?.replace(/px$/, ' px')}</code>
            </TableHead>
            <TableCell>
              <Button variant="outline" size={size}>
                创建
              </Button>
            </TableCell>
            <TableCell>
              <Button variant="outline" size={size}>
                <Plus aria-hidden="true" />
                创建
              </Button>
            </TableCell>
            <TableCell>
              <Button variant="outline" size={size}>
                继续
                <ArrowRight aria-hidden="true" />
              </Button>
            </TableCell>
            <TableCell>
              <Tooltip content="创建任务">
                <Button variant="ghost" size={iconSize} aria-label={`${label} 尺寸创建任务`}>
                  <Plus aria-hidden="true" />
                </Button>
              </Tooltip>
            </TableCell>
          </TableRow>
        ))}
      </tbody>
    </Table>
  );
}

const matrixSurface =
  'overflow-hidden rounded-lg border border-border bg-card [&_th]:px-2 [&_td]:px-2 max-sm:[&_th]:px-1 max-sm:[&_td]:px-1 [&_tbody>tr:last-child]:border-b-0 [&_tr:hover]:bg-transparent';

export const Workbench: StoryObj<typeof meta> = {
  render: () => (
    <ButtonWorkbench>
      <div className="grid items-start gap-5 @min-[64rem]:grid-cols-[1.1fr_1fr]">
        <CatalogPanel title="状态对照">
          <div className={matrixSurface}>
            <StateMatrix />
          </div>
        </CatalogPanel>
        <CatalogPanel title="尺寸与图标">
          <div className={matrixSurface}>
            <SizeMatrix />
          </div>
        </CatalogPanel>
      </div>
    </ButtonWorkbench>
  ),
};
