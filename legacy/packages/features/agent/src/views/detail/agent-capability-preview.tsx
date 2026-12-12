import { useService } from '@batonai/bedrock/di/react';
import { useLocale, usePersistCallback, useTranslator } from '@batonai/ui';
import { Badge, Button, SemanticIcon, TruncatedText } from '@batonai/ui/components';
import { FileText, Layers, Terminal } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import type { AgentSettingsSection } from '../settings/use-agent-settings';
import { memoryBytesLabel, memoryRelativeDate } from '../shared/memory-presentation';

export const AgentCapabilityPreview = observer(function AgentCapabilityPreview({
  agentId,
  onSettings,
}: {
  agentId: string;
  onSettings: (section: AgentSettingsSection) => void;
}) {
  const t = useTranslator(agentMessages);
  const locale = useLocale();
  const service = useService(IAgentService);
  const agent = service.agent(agentId);
  const memory = service.memory(agentId);
  const managed = agent?.mcpConfig?.mcpServers ?? {};
  const inherited = service
    .runtimeMcp(agent?.provider ?? 'scripted')
    .servers.filter((server) => !Object.hasOwn(managed, server.name));
  const servers = [
    ...Object.entries(managed),
    ...inherited.map((server) => [server.name, server] as const),
  ];
  const openMcp = usePersistCallback(() => onSettings('mcp'));
  const openMemory = usePersistCallback(() => onSettings('memory'));
  return (
    <section className="grid gap-2">
      <h2 className="text-task-body font-semibold">{t('capabilityMemory')}</h2>
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <Button variant="preview" size="preview" onClick={openMcp}>
          <span className="flex items-center gap-2">
            <SemanticIcon tone="mcp" size="compact">
              <Terminal className="size-3.5" />
            </SemanticIcon>
            <span className="relative -top-px text-task-body font-semibold">
              {t('mcpServices')}
            </span>
            <span className="relative left-1 ml-auto">
              <Badge variant="raised" size="counter">
                {`${Object.keys(managed).length} + ${inherited.length}`}
              </Badge>
            </span>
          </span>
          <span className="relative -top-px mt-3 mb-1 block h-px ring-shadow-top" />
          {servers.slice(0, 2).map(([name, server]) => (
            <span
              key={name}
              className="relative -top-px flex h-6.5 items-center gap-2.5 text-task-property"
            >
              <span
                aria-hidden="true"
                className="size-1.5 shrink-0 translate-x-0.75 rounded-full bg-success-foreground"
              />
              <span className="min-w-0 flex-1 font-mono font-medium">
                <TruncatedText text={name} focusable={false} />
              </span>
              <span
                className={`relative top-px font-mono text-micro ${server.url ? 'text-muted-foreground' : 'text-mcp-foreground'}`}
              >
                {server.url ? 'HTTP' : 'STDIO'}
              </span>
            </span>
          ))}
          {!servers.length && (
            <span className="block py-3 text-caption text-muted-foreground">
              {t('noMcpServers')}
            </span>
          )}
          <span className="relative -top-px block text-task-chip text-faint-foreground">
            {inherited.length
              ? t('inheritedMcpHint', { count: inherited.length })
              : t('manageMcpHint')}
          </span>
        </Button>
        <Button variant="preview" size="preview" onClick={openMemory}>
          <span className="flex items-center gap-2">
            <SemanticIcon size="compact">
              <Layers className="size-3.5" />
            </SemanticIcon>
            <span className="relative -top-px text-task-body font-semibold">
              {t('localMemory')}
            </span>
            <span className="ml-auto">
              <Badge variant="raised" size="count">
                {t('entryCount', { count: memory?.entries.length ?? 0 })}
              </Badge>
            </span>
          </span>
          <span className="relative -top-px mt-3 mb-1 block h-px ring-shadow-top" />
          {memory?.recentEntries.slice(0, 2).map((entry) => (
            <span
              key={entry.path}
              className="relative -top-px flex h-6.5 items-center gap-1.75 text-task-property"
            >
              <FileText className="size-3.25 text-muted-foreground" />
              <span className="min-w-0 flex-1 font-mono font-medium">
                <TruncatedText
                  focusable={false}
                  text={entry.path.split('/').at(-1) ?? entry.path}
                />
              </span>
              <span className="text-task-chip text-faint-foreground">
                {memoryRelativeDate(entry.updatedAt, locale)}
              </span>
            </span>
          ))}
          {!memory?.entries.length && (
            <span className="block py-3 text-caption text-muted-foreground">
              {memory?.status === 'loading'
                ? t('loading')
                : memory?.status === 'error'
                  ? t('loadMemoryFailed')
                  : t('noMemoryPreview')}
            </span>
          )}
          <span className="relative -top-px block text-task-chip text-faint-foreground">
            {t('localMemorySize', { size: memoryBytesLabel(memory?.totalBytes ?? 0) })}
          </span>
        </Button>
      </div>
    </section>
  );
});
