import { Button, Spinner, Table, TableCell, TableHead, TableRow } from '@batonai/ui/components';
import { ArrowRight, Check, Plus } from '@batonai/ui/icons';
import { useEffect, useState } from 'react';
import { CatalogPanel } from './catalog-layout';
import { ComponentWorkbench } from './component-workbench';
import { usePreviewTokens } from './preview-tokens';

const variants = [
  { id: 'default', title: '主要操作', action: '创建任务' },
  { id: 'outline', title: '次要操作', action: '取消' },
  { id: 'secondary', title: '柔和操作', action: '保存草稿' },
  { id: 'ghost', title: '工具操作', action: '更多操作' },
  { id: 'selected', title: '已激活', action: '仅看未完成' },
  { id: 'accent', title: '活动提示', action: '查看更新' },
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

function StateMatrix() {
  return (
    <Table aria-label="按钮状态预览">
      <thead>
        <TableRow>
          <TableHead scope="col">变体</TableHead>
          <TableHead scope="col">默认</TableHead>
          <TableHead scope="col">禁用</TableHead>
          <TableHead scope="col">处理中</TableHead>
        </TableRow>
      </thead>
      <tbody>
        {variants.map(({ id, title, action }) => (
          <TableRow key={id}>
            <TableHead scope="row">
              <span className="block text-foreground">{title}</span>
              <code className="text-caption">{id}</code>
            </TableHead>
            <TableCell>
              <Button variant={id} aria-pressed={id === 'selected' || undefined}>
                {action}
              </Button>
            </TableCell>
            <TableCell>
              <Button variant={id} aria-pressed={id === 'selected' || undefined} disabled>
                {action}
              </Button>
            </TableCell>
            <TableCell>
              <Button
                variant={id}
                aria-pressed={id === 'selected' || undefined}
                disabled
                aria-busy="true"
              >
                <Spinner />
                处理中…
              </Button>
            </TableCell>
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
              <Button size={size}>创建任务</Button>
            </TableCell>
            <TableCell>
              <Button size={size}>
                <Plus aria-hidden="true" />
                创建任务
              </Button>
            </TableCell>
            <TableCell>
              <Button size={size}>
                继续
                <ArrowRight aria-hidden="true" />
              </Button>
            </TableCell>
            <TableCell>
              <Button size={iconSize} aria-label={`${label} 尺寸创建任务`}>
                <Plus aria-hidden="true" />
              </Button>
            </TableCell>
          </TableRow>
        ))}
      </tbody>
    </Table>
  );
}

export function ButtonWorkbench() {
  const [submission, setSubmission] = useState<'idle' | 'pending' | 'success' | 'canceled'>('idle');
  const [filterActive, setFilterActive] = useState(false);
  const pending = submission === 'pending';
  const submitted = submission === 'success';

  useEffect(() => {
    if (pending) {
      const timer = window.setTimeout(() => setSubmission('success'), 650);
      return () => window.clearTimeout(timer);
    }
  }, [pending]);

  const reset = () => {
    setSubmission('idle');
    setFilterActive(false);
  };

  return (
    <ComponentWorkbench
      title="按钮"
      status={submitted ? '任务已提交' : submission === 'canceled' ? '已取消提交' : undefined}
      onReset={reset}
      preview={
        <form
          aria-label="提交任务"
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            setSubmission('pending');
          }}
          onReset={() => setSubmission(submitted ? 'idle' : 'canceled')}
        >
          <Button type="submit" disabled={pending || submitted} aria-busy={pending || undefined}>
            {pending && <Spinner size="sm" />}
            {pending ? '提交中…' : '提交任务'}
          </Button>
          <Button variant="outline" type="reset" disabled={pending}>
            {submitted ? '重新提交' : '取消'}
          </Button>
        </form>
      }
      matrix={<StateMatrix />}
      scenario={
        <div className="grid justify-items-start gap-3">
          <Button
            size="sm"
            variant={filterActive ? 'selected' : 'outline'}
            aria-pressed={filterActive}
            onClick={() => setFilterActive((active) => !active)}
          >
            <Check className={filterActive ? undefined : 'invisible'} aria-hidden="true" />
            仅看未完成
          </Button>
          <ul className="grid gap-1.5 text-label">
            <li>检查构建结果</li>
            {!filterActive && <li className="text-muted-foreground">发布准备（已完成）</li>}
          </ul>
        </div>
      }
    >
      <CatalogPanel title="尺寸与图标">
        <div className="catalog-panel-body">
          <SizeMatrix />
        </div>
      </CatalogPanel>
    </ComponentWorkbench>
  );
}
