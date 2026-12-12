import { useService } from '@batonai/bedrock/di/react';
import { SessionComposer } from '@batonai/session-base/views';
import { usePersistCallback } from '@batonai/ui';
import type { ConversationComposerProps } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IDelegationBaseService } from '../delegation-base/delegation-base.interface';
export const DelegationComposer = observer(function DelegationComposer({
  sessionKey,
  readOnly,
  onSubmit,
  context,
  editorRef,
  onJumpToQuote,
}: {
  readonly sessionKey: string;
  readonly readOnly?: boolean;
  readonly onSubmit?: () => void;
  readonly context?: Pick<ConversationComposerProps, 'model' | 'permission'>;
  readonly editorRef?: ConversationComposerProps['editorRef'];
  readonly onJumpToQuote?: ConversationComposerProps['onJumpToQuote'];
}) {
  const service = useService(IDelegationBaseService),
    targets = service.targets;
  const select = usePersistCallback(
    (value: Parameters<NonNullable<ConversationComposerProps['onReferenceSelect']>>[0]) =>
      service.selectMention(sessionKey, value.id, value.text),
  );
  const presentation = useMemo<Partial<ConversationComposerProps>>(
    () => ({
      ...context,
      editorRef,
      onJumpToQuote,
      references: {
        categories: [
          {
            value: 'delegation',
            label: '派给',
            options: targets.map((t) => ({
              value: `${t.kind}:${t.id}`,
              label: t.name,
              description: t.description,
            })),
          },
        ],
      },
      onReferenceSelect: select,
    }),
    [targets, context, editorRef, onJumpToQuote],
  );
  return (
    <SessionComposer
      sessionKey={sessionKey}
      readOnly={readOnly}
      presentation={presentation}
      onSubmit={onSubmit}
    />
  );
});
