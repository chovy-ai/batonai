import { usePersistCallback } from '@batonai/ui';
import { Input } from '@batonai/ui/components';
import * as icons from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { type ChangeEvent, useId, useState } from 'react';
import { CatalogPage, CatalogPanel } from './catalog-layout';
import { IconSizeExamples, IconStatusExamples, IconTaskExample } from './icon-examples';

const meta = { title: 'Foundations/Icons', tags: ['catalog'] } satisfies Meta;
export default meta;

const iconEntries = Object.entries(icons);

function normalizeName(name: string) {
  return name.toLowerCase().replace(/[\s_-]+/g, '');
}

function IconIndex() {
  const inputId = useId();
  const [query, setQuery] = useState('');
  const search = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setQuery(event.currentTarget.value);
  });
  const term = normalizeName(query);
  const matches = iconEntries.filter(([name]) => normalizeName(name).includes(term));

  return (
    <CatalogPanel title="图标目录" source="@batonai/ui/icons">
      <div className="catalog-panel-body grid gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <label htmlFor={inputId} className="grid w-full max-w-xs gap-1 text-sm">
            搜索图标
            <Input
              type="search"
              id={inputId}
              placeholder="例如 CircleCheck"
              value={query}
              onChange={search}
            />
          </label>
          <p role="status" className="text-xs text-muted-foreground">
            {matches.length > 0 ? `${matches.length} 枚图标` : '没有匹配的图标'}
          </p>
        </div>
        {matches.length > 0 && (
          <ul aria-label="图标" className="catalog-icon-grid">
            {matches.map(([name, Icon]) => (
              <li key={name} className="catalog-icon">
                <Icon aria-hidden="true" size={16} />
                <code>{name}</code>
              </li>
            ))}
          </ul>
        )}
      </div>
    </CatalogPanel>
  );
}

export const Catalog: StoryObj<typeof meta> = {
  render: () => (
    <CatalogPage title="图标" description="预览图标在任务列表中的用法，或按导出名称查找。">
      <IconTaskExample />
      <div className="catalog-panels">
        <IconSizeExamples />
        <IconStatusExamples />
      </div>
      <IconIndex />
    </CatalogPage>
  ),
};
