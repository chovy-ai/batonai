import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { type PermissionModeChoice, PermissionModePicker } from '@batonai/ui/components';
import { Folder } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IConversationService } from '../conversation/conversation.interface';
import { conversationMessages } from './conversation-i18n';

export const ConversationContextStrip = observer(function ConversationContextStrip() {
  const conversation = useService(IConversationService);
  const t = useTranslator(conversationMessages);
  const { model } = conversation;

  const permissionLabels = useMemo(
    () => ({
      permissionMode: t('permissionMode'),
      permissionDefault: t('permissionDefault'),
      permissionAuto: t('permissionAuto'),
      permissionFullAccess: t('permissionFullAccess'),
    }),
    [t],
  );

  const handlePermission = usePersistCallback((mode: PermissionModeChoice) => {
    void conversation.setPermissionMode(mode);
  });

  return (
    <>
      <div className="flex min-w-0 items-center gap-1.5">
        {model.cwd ? (
          <>
            <Folder className="size-3.5 shrink-0 opacity-75" aria-hidden />
            <span className="truncate font-mono">{model.cwd}</span>
          </>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center">
        <PermissionModePicker
          value={model.settings.permissionMode}
          labels={permissionLabels}
          onChange={handlePermission}
        />
      </div>
    </>
  );
});
