import { useService } from '@batonai/bedrock/di/react';
import { conversationProviderIcons } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';

export const ConversationHeaderProviderBadge = observer(function ConversationHeaderProviderBadge({
  conversationId,
}: {
  readonly conversationId: string;
}) {
  const service = useService(IAgentConversationService);
  const conversation = service.conversation(conversationId);
  const provider = conversation?.summary?.provider;
  const configured = conversation?.settings.model;
  if (!provider) {
    return null;
  }
  const models = service.providers.models.get(provider);
  const selected = configured
    ? models?.find((model) => model.id === configured)
    : models?.find((model) => model.isDefault);
  const label = selected?.name || configured;
  if (!label) {
    return null;
  }
  return (
    <span className="hidden h-5 shrink-0 items-center gap-1.5 rounded-sm bg-muted px-2 text-interaction font-medium text-muted-foreground @[800px]:inline-flex [&_svg]:size-3">
      {conversationProviderIcons[provider]}
      {label}
    </span>
  );
});
