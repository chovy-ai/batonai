import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Empty, Popover, Spinner, TruncatedText } from '@batonai/ui/components';
import { FileText, Folder } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type KeyboardEvent, type MouseEvent, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';

interface Props {
  readonly conversationId: string;
  readonly changesOnly?: boolean;
  readonly selectedPath?: string;
}

export const ConversationResourcePicker = observer(function ConversationResourcePicker({
  conversationId,
  changesOnly = false,
  selectedPath,
}: Props) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const state = service.resources(conversationId);
  const [open, setOpen] = useState(false);
  const label = changesOnly ? t('selectChangedFile') : t('browseConversationResources');
  const paths = new Set<string>();
  const files = new Map<string, string>();
  for (const entry of state?.entries ?? []) {
    if (entry.kind === 'change') {
      paths.add(entry.change.path);
    } else if (!changesOnly) {
      files.set(entry.file.fileId, entry.file.name);
    }
  }
  const changeOpen = usePersistCallback((shown: boolean) => {
    setOpen(shown);
    if (shown) {
      service.loadResources(conversationId);
    }
  });
  const chooseChange = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const path = event.currentTarget.value;
    setOpen(false);
    service.activateSideTab(conversationId, { kind: 'changes', key: 'changes', path });
  });
  const chooseFile = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.value;
    const name = files.get(id);
    if (name) {
      setOpen(false);
      service.openAttachment(conversationId, id, name);
    }
  });
  const retry = usePersistCallback(() => service.loadResources(conversationId));
  const more = usePersistCallback(() => service.loadResources(conversationId, true));
  const moveFocus = usePersistCallback((event: KeyboardEvent<HTMLButtonElement>) => {
    const parent = event.currentTarget.closest('[data-resource-list]');
    const options = Array.from(
      parent?.querySelectorAll<HTMLButtonElement>('button[data-resource-choice]') ?? [],
    );
    const index = options.indexOf(event.currentTarget);
    const direction = {
      ArrowDown: index + 1,
      ArrowUp: index - 1,
      Home: 0,
      End: options.length - 1,
    }[event.key];
    if (direction !== undefined && options.length) {
      event.preventDefault();
      options[Math.max(0, Math.min(direction, options.length - 1))]?.focus();
    }
  });
  return (
    <Popover
      label={label}
      align="end"
      open={open}
      onOpenChange={changeOpen}
      showTriggerTooltip
      trigger={
        <Button variant="ghost" size={changesOnly ? 'xs' : 'icon-sm'} aria-label={label}>
          <Folder aria-hidden="true" />
          {changesOnly && t('sideTabFiles')}
        </Button>
      }
    >
      <div className="grid w-72 max-w-full min-w-0 gap-2 p-2">
        {state?.loading && <Spinner size="sm" aria-label={t('loadingConversationResources')} />}
        {state?.error && (
          <div className="grid gap-1">
            <p role="alert" className="text-caption text-destructive">
              {state.error.message}
            </p>
            <Button size="xs" variant="outline" onClick={retry}>
              {t('retry')}
            </Button>
          </div>
        )}
        {!state?.loading && !state?.error && !paths.size && !files.size && (
          <Empty
            title={changesOnly ? t('noChanges') : t('noConversationResources')}
            density="compact"
          />
        )}
        <div
          className="baton-scrollbar grid max-h-72 min-w-0 gap-1 overflow-auto"
          data-resource-list=""
        >
          {[...paths].map((path) => (
            <Button
              key={`change:${path}`}
              value={path}
              data-resource-choice=""
              onKeyDown={moveFocus}
              size="sm"
              variant={path === selectedPath ? 'selected' : 'ghost'}
              onClick={chooseChange}
            >
              <FileText aria-hidden="true" />
              <span className="min-w-0 flex-1 text-left">
                <TruncatedText text={path} focusable={false} />
              </span>
            </Button>
          ))}
          {[...files].map(([id, name]) => (
            <Button
              key={id}
              value={id}
              data-resource-choice=""
              onKeyDown={moveFocus}
              size="sm"
              variant="ghost"
              onClick={chooseFile}
            >
              <FileText aria-hidden="true" />
              <span className="min-w-0 flex-1 text-left">
                <TruncatedText text={name} focusable={false} />
              </span>
            </Button>
          ))}
        </div>
        {state?.nextBefore && (
          <Button size="xs" variant="outline" onClick={more} disabled={state.loading}>
            {t('loadEarlierResources')}
          </Button>
        )}
      </div>
    </Popover>
  );
});
