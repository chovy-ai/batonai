import { useService } from '@batonai/bedrock/di/react';
import { cn, usePersistCallback, useTranslator } from '@batonai/ui';
import { Badge, Button, ScrollArea } from '@batonai/ui/components';
import { Bot } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import type { MouseEvent } from 'react';
import { AGENT_ROUTER_ID, IMemoryService } from '../memory/contract/memory.interface';
import { memoryMessages } from './memory-i18n';

export const MemoryStoreList = observer(function MemoryStoreList() {
  const memory = useService(IMemoryService);
  const t = useTranslator(memoryMessages);

  const handleSelectClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const agentId = event.currentTarget.dataset.agentId;
    if (agentId) {
      void memory.selectAgent(agentId);
    }
  });

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b border-border/60 px-3 py-2 text-xs font-medium text-muted-foreground">
        {t('agentsHeading')}
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <ul className="flex flex-col gap-0.5 p-2">
          {memory.model.agents.map((agent) => {
            const active = memory.model.selectedAgentId === agent.agentId;
            const isRouter = agent.agentId === AGENT_ROUTER_ID;
            return (
              <li key={agent.agentId}>
                <Button
                  variant="ghost"
                  size="sm"
                  data-agent-id={agent.agentId}
                  onClick={handleSelectClick}
                  className={cn(
                    'h-auto w-full justify-start gap-2 px-2.5 py-2 text-left text-xs font-normal',
                    active && 'bg-accent text-accent-foreground font-medium',
                  )}
                >
                  <Bot className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{agent.name}</span>
                  {isRouter ? (
                    <Badge variant="secondary" size="sm">
                      {t('routerBadge')}
                    </Badge>
                  ) : agent.provider ? (
                    <span className="shrink-0 text-2xs text-muted-foreground">
                      {agent.provider}
                    </span>
                  ) : null}
                </Button>
              </li>
            );
          })}
        </ul>
      </ScrollArea>
    </div>
  );
});
