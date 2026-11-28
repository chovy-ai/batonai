import { ConversationDelegationCard } from '@batonai/ui/components';
import { AntigravityLogo, ClaudeLogo, OpenAIBlossom } from '@batonai/ui/icons';
import { delegations } from './content-fixtures';
import { noop } from './stream-fixtures';

export function renderDelegation(variant: string) {
  const row = delegations[Number(variant.slice(11))];
  return (
    row && (
      <ConversationDelegationCard
        {...row}
        icon={
          row.provider === 'Codex' ? (
            <OpenAIBlossom />
          ) : row.provider === 'Antigravity' ? (
            <AntigravityLogo />
          ) : (
            <ClaudeLogo />
          )
        }
        onOpen={noop}
      />
    )
  );
}
