import { Badge, Button, Spinner } from '@batonai/ui/components';
import { ArrowRight, Check, Plus } from '@batonai/ui/icons';
import { useState } from 'react';
import { ComponentPreview } from './component-preview';
import { ComponentPreviewPanel } from './component-preview-panel';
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
    <div className="component-preview-table-wrap baton-scrollbar">
      <table className="component-preview-table" aria-label="按钮状态预览">
        <thead>
          <tr>
            <th scope="col">变体</th>
            <th scope="col">默认</th>
            <th scope="col">禁用</th>
            <th scope="col">处理中</th>
          </tr>
        </thead>
        <tbody>
          {variants.map(({ id, title, action }) => (
            <tr key={id}>
              <th scope="row">
                <span>{title}</span>
                <code>{id}</code>
              </th>
              <td>
                <Button variant={id} aria-pressed={id === 'selected' || undefined}>
                  {action}
                </Button>
              </td>
              <td>
                <Button variant={id} aria-pressed={id === 'selected' || undefined} disabled>
                  {action}
                </Button>
              </td>
              <td>
                <Button
                  variant={id}
                  aria-pressed={id === 'selected' || undefined}
                  disabled
                  aria-busy="true"
                >
                  <Spinner />
                  处理中…
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SizeMatrix() {
  const { values } = usePreviewTokens(sizeTokens);

  return (
    <div className="component-preview-table-wrap baton-scrollbar">
      <table className="component-preview-table" aria-label="按钮尺寸与图标">
        <thead>
          <tr>
            <th scope="col">尺寸</th>
            <th scope="col">文字</th>
            <th scope="col">前置图标</th>
            <th scope="col">后置图标</th>
            <th scope="col">纯图标</th>
          </tr>
        </thead>
        <tbody>
          {sizes.map(({ size, label, iconSize, token }) => (
            <tr key={size} data-highlighted={size === 'default'}>
              <th scope="row">
                <span>{label}</span>
                <code>{values[token]?.replace(/px$/, ' px')}</code>
              </th>
              <td>
                <Button size={size}>创建任务</Button>
              </td>
              <td>
                <Button size={size}>
                  <Plus aria-hidden="true" />
                  创建任务
                </Button>
              </td>
              <td>
                <Button size={size}>
                  继续
                  <ArrowRight aria-hidden="true" />
                </Button>
              </td>
              <td>
                <Button size={iconSize} aria-label={`${label} 尺寸创建任务`}>
                  <Plus aria-hidden="true" />
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ButtonWorkbench() {
  const [submitted, setSubmitted] = useState(false);
  const [filterActive, setFilterActive] = useState(false);

  return (
    <ComponentPreview title="按钮" component="Button">
      <ComponentPreviewPanel title="状态预览" label="按钮状态">
        <StateMatrix />
      </ComponentPreviewPanel>

      <section className="component-preview-group" aria-labelledby="button-sizes-heading">
        <h2 id="button-sizes-heading">尺寸与图标</h2>
        <div className="component-preview-frame">
          <SizeMatrix />
        </div>
      </section>

      <section className="component-preview-group" aria-labelledby="button-context-heading">
        <h2 id="button-context-heading">使用示例</h2>
        <div className="component-preview-context">
          <div className="component-preview-frame component-preview-sample">
            <h3>提交与反馈</h3>
            <form
              className="flex flex-wrap items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                setSubmitted(true);
              }}
              onReset={() => setSubmitted(false)}
            >
              <Button type="submit" disabled={submitted}>
                提交任务
              </Button>
              <Button variant="outline" type="reset">
                {submitted ? '重新填写' : '取消'}
              </Button>
              {submitted && (
                <Badge variant="success" role="status">
                  已提交
                </Badge>
              )}
            </form>
          </div>
          <div className="component-preview-frame component-preview-sample">
            <h3>筛选状态</h3>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant={filterActive ? 'selected' : 'outline'}
                aria-pressed={filterActive}
                onClick={() => setFilterActive((active) => !active)}
              >
                <Check className={filterActive ? undefined : 'invisible'} aria-hidden="true" />
                仅看未完成
              </Button>
            </div>
          </div>
          <div className="component-preview-frame component-preview-sample">
            <h3>紧凑工具栏</h3>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="icon-xs" variant="ghost" aria-label="添加快捷操作">
                <Plus aria-hidden="true" />
              </Button>
              <Button size="xs" variant="outline">
                批量操作
              </Button>
            </div>
          </div>
        </div>
      </section>
    </ComponentPreview>
  );
}
