import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, EmptyState, SearchInput, Spinner } from '@batonai/ui/components';
import { Circle, CircleDot, Monitor } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type MouseEvent, useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { providers } from '../shared/agent-presentation';

interface AgentProviderStepProps {
  draftKey: string;
}

export const AgentProviderStep = observer(function AgentProviderStep({
  draftKey,
}: AgentProviderStepProps) {
  const service = useService(IAgentService);
  const model = service.draft(draftKey);
  const catalog = service.providers;
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const runtime = catalog.providers.filter(
    ({ provider }) =>
      catalog.hostname.toLowerCase().includes(query) ||
      providers[provider].label.toLowerCase().includes(query),
  );
  const available = catalog.providers.filter((provider) => provider.available).length;
  const select = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const provider = catalog.providers.find(
      ({ provider, available }) => available && provider === event.currentTarget.dataset.provider,
    )?.provider;
    if (provider) {
      service.updateDraft(draftKey, { provider });
      void service.loadProviderModels(provider);
    }
  });
  const retry = usePersistCallback(() => void service.loadProviderCatalog());

  return (
    <div className="mx-auto max-w-176 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-title font-medium">这个智能体在哪里运行？</h2>
        <div className="w-60">
          <SearchInput
            placeholder="搜索 Provider 或机器"
            aria-label="搜索 Provider 或机器"
            value={search}
            onValueChange={setSearch}
            shortcut
          />
        </div>
      </div>
      <section className="divide-y divide-border overflow-hidden rounded-lg border border-border">
        <h3 className="flex h-9 items-center gap-2 px-4 text-caption font-medium">
          <Monitor size={14} />
          机器 <span className="font-normal text-muted-foreground">1</span>
        </h3>
        <div className="flex min-h-11 flex-wrap items-center gap-3 px-4 text-label">
          <span className="grid size-7 place-items-center rounded-lg border border-border text-muted-foreground">
            <Monitor size={14} />
          </span>
          <span className="font-medium">{catalog.hostname || '—'}</span>
          <span className="rounded-sm bg-muted px-1.5 text-micro text-muted-foreground">本机</span>
          <span className="ml-auto text-caption text-muted-foreground">{`${available} 个 Provider`}</span>
          <span className="flex items-center gap-1.5 text-caption text-muted-foreground">
            <span className="size-2 rounded-full bg-success-foreground" />
            在线
          </span>
        </div>
        {catalog.providerLoad.status === 'error' ? (
          <EmptyState
            title="无法加载 Provider"
            description={catalog.providerLoad.error?.message}
            action={
              <Button variant="outline" onClick={retry}>
                重试
              </Button>
            }
          />
        ) : catalog.providerLoad.status === 'loading' ? (
          <div className="p-4" role="status">
            <Spinner size="sm" />
            <span className="sr-only">加载中…</span>
          </div>
        ) : (
          <fieldset className="grid gap-1 p-2 pl-8" aria-label="选择 Provider">
            {runtime.map(({ provider, available, version }) => {
              const { label, icon: Icon, command } = providers[provider];
              const picked = model?.draft.provider === provider;
              return (
                <div key={provider} className="flex flex-wrap items-center gap-2">
                  <Button
                    variant={picked ? 'selected' : 'ghost'}
                    disabled={!available}
                    aria-pressed={picked}
                    data-provider={provider}
                    onClick={select}
                  >
                    {picked ? <CircleDot /> : <Circle />}
                    <Icon />
                    {label}
                    {version && (
                      <code className="text-caption text-muted-foreground">{version}</code>
                    )}
                  </Button>
                  {!available && (
                    <span className="text-caption text-muted-foreground">{`请安装 ${label}，并确认 ${command} 可在终端运行。`}</span>
                  )}
                </div>
              );
            })}
            {!runtime.length && (
              <p className="p-2 text-caption text-muted-foreground">没有匹配的 Provider</p>
            )}
          </fieldset>
        )}
      </section>
      {model?.errors.provider && (
        <p role="alert" className="text-label text-destructive">
          {model.errors.provider}
        </p>
      )}
    </div>
  );
});
