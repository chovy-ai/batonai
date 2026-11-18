import { Button } from '@batonai/ui/components';
import * as icons from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { CatalogPage, CatalogPanel } from './catalog-layout';

const meta = { title: 'Foundations/Icons', tags: ['catalog'] } satisfies Meta;
export default meta;

const examples = [
  { size: 'icon-xs', context: '密集列表' },
  { size: 'icon-sm', context: '紧凑工具栏' },
  { size: 'icon', context: '常规操作' },
] as const;

export const Catalog: StoryObj<typeof meta> = {
  render: () => (
    <CatalogPage title="图标" description="从 @batonai/ui/icons 引用。下方名称与代码导出一致。">
      <CatalogPanel title="图标按钮" source="Button / Lucide">
        <div className="catalog-panel-body grid gap-3">
          <ul className="flex flex-wrap gap-4">
            {examples.map(({ size, context }) => (
              <li key={size} className="flex items-center gap-2">
                <Button variant="outline" size={size} aria-label={`${context}中的添加操作`}>
                  <icons.Plus aria-hidden="true" />
                </Button>
                <span>
                  {context} <code className="text-xs text-muted-foreground">{size}</code>
                </span>
              </li>
            ))}
          </ul>
          <p className="text-muted-foreground">
            由控件尺寸决定图标大小。带文字的按钮隐藏装饰图标，纯图标按钮用 aria-label 描述动作。
          </p>
        </div>
      </CatalogPanel>
      <ul className="catalog-icon-grid">
        {Object.entries(icons).map(([name, Icon]) => (
          <li key={name} className="catalog-icon">
            <Icon aria-hidden="true" size={20} />
            <code>{name}</code>
          </li>
        ))}
      </ul>
    </CatalogPage>
  ),
};
