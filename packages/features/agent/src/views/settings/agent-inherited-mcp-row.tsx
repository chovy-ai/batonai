import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { Badge, SemanticIcon, TruncatedText } from '@batonai/ui/components';
import { Link, Terminal } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';

export const AgentInheritedMcpRow = observer(function AgentInheritedMcpRow({
  agentId,
  name,
}: {
  agentId: string;
  name: string;
}) {
  const service = useService(IAgentService);
  const t = useTranslator(agentMessages);
  const agent = service.agent(agentId);
  const server = service
    .runtimeMcp(agent?.provider ?? 'scripted')
    .servers.find((item) => item.name === name);
  const overridden = Object.hasOwn(agent?.mcpConfig?.mcpServers ?? {}, name);
  if (!server) {
    return null;
  }
  return (
    <div className="flex min-h-17 items-center gap-4 pl-4 pr-5 py-3">
      <div
        className={`flex min-w-0 flex-1 items-center gap-4 ${overridden ? 'opacity-overridden' : ''}`}
      >
        <SemanticIcon tone="neutral">{server.url ? <Link /> : <Terminal />}</SemanticIcon>
        <div className="grid min-w-0 flex-1 gap-0.5">
          <div
            className={`relative -top-px text-body font-medium ${overridden ? 'text-muted-foreground' : ''}`}
          >
            <TruncatedText text={name} />
          </div>
          <div className="font-mono text-caption text-muted-foreground">
            <TruncatedText text={`${server.url ? 'HTTP' : 'STDIO'} · ${server.path}`} />
          </div>
        </div>
      </div>
      <Badge size="meta" variant={overridden ? 'warning' : 'soft'} className="min-w-13 font-medium">
        {t(overridden ? 'mcpOverridden' : 'mcpInherited')}
      </Badge>
    </div>
  );
});
