import { AntigravityLogo, Bot, ClaudeLogo, OpenAIBlossom } from '@batonai/ui/icons';
import { memo } from 'react';

export interface AgentProviderIconProps {
  readonly provider?: string;
  readonly size?: number;
}

export const AgentProviderIcon = memo(function AgentProviderIcon({
  provider,
  size = 14,
}: AgentProviderIconProps) {
  switch (provider) {
    case 'claude':
      return <ClaudeLogo size={size} aria-hidden="true" />;
    case 'codex':
      return <OpenAIBlossom size={size} aria-hidden="true" />;
    case 'antigravity':
      return <AntigravityLogo size={size} aria-hidden="true" className="shrink-0" />;
    default:
      return <Bot size={size} aria-hidden="true" className="shrink-0 text-muted-foreground" />;
  }
});
