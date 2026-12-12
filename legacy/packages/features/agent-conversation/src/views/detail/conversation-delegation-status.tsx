import { DelegationRunningBar } from '@batonai/delegation-base/views';
import { observer } from 'mobx-react-lite';
export const ConversationDelegationStatus = observer(function ConversationDelegationStatus({
  conversationId,
}: {
  readonly conversationId: string;
}) {
  return <DelegationRunningBar kind="agentconversation" id={conversationId} />;
});
