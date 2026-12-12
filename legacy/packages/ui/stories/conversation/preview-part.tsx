import {
  Button,
  Collapsible,
  ConversationDelegationCard,
  ConversationMarkdown,
  ConversationMessage,
  ConversationMessageActions,
  ConversationToolDetails,
  RunStatus,
  Tooltip,
} from '@batonai/ui/components';
import type { DateInput } from '@batonai/ui/format';
import { GitFork } from '@batonai/ui/icons';
import { memo } from 'react';
import type { ConversationPart } from './preview-conversation-types';
import { usePreviewDisclosure } from './preview-disclosure';

function noop() {}

export const PreviewPart = memo(function PreviewPart({
  part,
  pending,
  timestamp,
  onFork,
  onDisclosureChange,
}: {
  part: ConversationPart;
  pending: boolean;
  timestamp?: DateInput;
  onFork?: () => void;
  onDisclosureChange: (open: boolean) => void;
}) {
  const [open, change] = usePreviewDisclosure(`part:${part.id}`, onDisclosureChange);
  switch (part.kind) {
    case 'reply':
      return part.markdown ? (
        <ConversationMessage
          label="智能体回复"
          footer={
            pending ? undefined : (
              <ConversationMessageActions
                copyText={part.markdown}
                copyLabel="复制回复"
                timestamp={timestamp}
              >
                {onFork && (
                  <Tooltip content="从此处创建分支">
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      aria-label="从此处创建分支"
                      onClick={onFork}
                    >
                      <GitFork aria-hidden="true" />
                    </Button>
                  </Tooltip>
                )}
              </ConversationMessageActions>
            )
          }
        >
          <div data-conversation-quote-source={part.id}>
            <ConversationMarkdown text={part.markdown} />
          </div>
        </ConversationMessage>
      ) : null;
    case 'thinking':
      return (
        <Collapsible title="思考" appearance="inline" open={open} onOpenChange={change}>
          <p className="whitespace-pre-wrap text-muted-foreground [overflow-wrap:anywhere]">
            {part.text}
          </p>
        </Collapsible>
      );
    case 'delegation':
      return (
        <ConversationDelegationCard
          title={part.title}
          provider={part.provider}
          status={part.status}
          onOpen={noop}
        />
      );
    case 'tool':
      return (
        <ConversationToolDetails
          title={part.title}
          summary={part.status !== 'completed' ? <RunStatus status={part.status} /> : undefined}
          open={open}
          onOpenChange={change}
          command={part.command}
          output={part.output}
        />
      );
  }
});
