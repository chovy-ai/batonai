import { usePersistCallback } from '@batonai/ui';
import { Input, TooltipProvider } from '@batonai/ui/components';
import * as icons from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { type ChangeEvent, useId, useState } from 'react';
import { CatalogPage, CatalogPanel } from './catalog-layout';
import { IconSizeExamples, IconStatusExamples, IconTaskExample } from './icon-examples';

const meta = { title: 'Foundations/Icons', tags: ['catalog'] } satisfies Meta;
export default meta;

const iconUsages: Partial<Record<string, string>> = {
  AtSign: '提及（@）',
  ClaudeLogo: 'Claude Code · 对话',
  OpenAIBlossom: 'Codex · 对话',
  SendMessage: '发送消息',
  ShieldCheck: '访问权限 · 完全访问',
  StopRun: '运行中 · 停止运行',
};
const iconEntries = Object.entries(icons).map(([name, Icon]) => ({
  name,
  Icon,
  usage: iconUsages[name],
}));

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
  const matches = iconEntries.filter(
    ({ name, usage }) =>
      normalizeName(name).includes(term) || normalizeName(usage ?? '').includes(term),
  );

  return (
    <CatalogPanel title="图标目录">
      <div className="catalog-panel-body grid gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <label htmlFor={inputId} className="grid w-full max-w-xs gap-1 text-label font-medium">
            搜索图标
            <Input
              type="search"
              id={inputId}
              placeholder="例如 CircleCheck 或发送消息"
              value={query}
              onChange={search}
            />
          </label>
          <p role="status" className="text-caption text-muted-foreground">
            {matches.length > 0 ? `${matches.length} 枚图标` : '没有匹配的图标'}
          </p>
        </div>
        {matches.length > 0 && (
          <ul aria-label="图标" className="catalog-icon-grid">
            {matches.map(({ name, Icon, usage }) => (
              <li key={name} className="catalog-icon">
                <code>{name}</code>
                <div className="grid content-center justify-items-center gap-1">
                  <Icon aria-hidden="true" size={28} />
                  {usage && <span className="text-caption text-muted-foreground">{usage}</span>}
                </div>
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
    <TooltipProvider>
      <CatalogPage title="图标">
        <IconTaskExample />
        <div className="catalog-panels">
          <IconSizeExamples />
          <IconStatusExamples />
        </div>
        <IconIndex />
      </CatalogPage>
    </TooltipProvider>
  ),
};
