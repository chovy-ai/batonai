import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, DropdownMenu, type MenuEntry, Tooltip } from '@batonai/ui/components';
import { Maximize2, Minimize2, Plus } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';

interface Props {
  readonly conversationId: string;
  readonly onOpenWeb: () => void;
}

export const ConversationSideActions = observer(function ConversationSideActions({
  conversationId,
  onOpenWeb,
}: Props) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const expanded = service.sideLayout(conversationId).expanded === true;
  const toggle = usePersistCallback(() => service.setSideExpanded(conversationId, !expanded));
  const openFile = usePersistCallback(() => void service.chooseSidePreview(conversationId, 'file'));
  const openFolder = usePersistCallback(
    () => void service.chooseSidePreview(conversationId, 'directory'),
  );
  const showSides = usePersistCallback(() =>
    service.activateSideTab(conversationId, { kind: 'sides', key: 'sides' }),
  );
  const actions = useMemo<readonly MenuEntry[]>(
    () => [
      { id: 'file', label: t('sideActionOpenFile'), onSelect: openFile },
      { id: 'folder', label: t('sideActionOpenFolder'), onSelect: openFolder },
      { id: 'web', label: t('sideActionOpenWeb'), onSelect: onOpenWeb },
      { id: 'side', label: t('sideActionViewSides'), onSelect: showSides },
    ],
    [onOpenWeb, t],
  );
  const expandLabel = expanded ? t('sideRestoreSplit') : t('expandSidePanel');
  return (
    <div className="-me-3 flex shrink-0 items-center pe-1 text-muted-foreground [&_button]:size-7 [&_button]:text-muted-foreground [&_svg]:size-3.75">
      <DropdownMenu
        align="end"
        items={actions}
        trigger={
          <Button size="icon-xs" variant="ghost" aria-label={t('sideAddContent')}>
            <Plus aria-hidden="true" />
          </Button>
        }
      />
      <Tooltip content={expandLabel}>
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label={expandLabel}
          aria-pressed={expanded}
          onClick={toggle}
        >
          {expanded ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
        </Button>
      </Tooltip>
    </div>
  );
});
