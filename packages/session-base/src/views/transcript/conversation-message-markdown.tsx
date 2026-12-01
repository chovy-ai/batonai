import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { ConversationMarkdown, toast } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { ISessionBaseService } from '../../session-base/session-base.interface';
import { conversationMessages } from '../i18n';

interface Props {
  readonly sessionKey: string;
  readonly text: string;
  readonly streaming?: boolean;
}

export const ConversationMessageMarkdown = observer(function ConversationMessageMarkdown({
  sessionKey,
  text,
  streaming,
}: Props) {
  const t = useTranslator(conversationMessages);
  const service = useService(ISessionBaseService);
  const openPath = usePersistCallback(async (path: string) => {
    const failure = await service.openResource(sessionKey, path);
    if (failure) {
      toast.error(t('cannotAccessFile'), {
        id: 'transcript-file-access',
        description: failure.message,
      });
    }
  });
  return (
    <ConversationMarkdown
      text={text}
      streaming={streaming}
      onOpenResource={service.canOpenResource(sessionKey) ? openPath : undefined}
    />
  );
});
