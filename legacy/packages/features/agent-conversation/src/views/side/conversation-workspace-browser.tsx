import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Alert, Button, Empty, PathText, Spinner } from '@batonai/ui/components';
import { ArrowUp, FileText, Folder, RefreshCw } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import type { MouseEvent } from 'react';
import {
  IAgentConversationService,
  workspaceResourceKey,
} from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';

interface ConversationWorkspaceBrowserProps {
  readonly conversationId: string;
  readonly root: string;
  readonly path: string;
  readonly grantId?: string;
}

export const ConversationWorkspaceBrowser = observer(function ConversationWorkspaceBrowser({
  conversationId,
  root,
  path,
  grantId,
}: ConversationWorkspaceBrowserProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const resource = service
    .workspace(conversationId)
    ?.directories.get(workspaceResourceKey(path, grantId));
  const openDirectory = usePersistCallback((next: string) => {
    service.activateSideTab(conversationId, {
      kind: 'folder',
      key: grantId
        ? `grant:${grantId}:${next}`
        : next === '.'
          ? 'workspace'
          : `folder:${root}:${next}`,
      root,
      grantId,
      path: next,
    });
  });
  const up = usePersistCallback(() => openDirectory(path.split('/').slice(0, -1).join('/') || '.'));
  const refresh = usePersistCallback(() => service.browseWorkspace(conversationId, path, grantId));
  const open = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const { path: next, kind } = event.currentTarget.dataset;
    if (!next) {
      return;
    }
    if (kind === 'directory') {
      openDirectory(next);
    } else {
      service.activateSideTab(conversationId, {
        kind: 'file',
        key: grantId ? `grant:${grantId}:${next}` : `file:${root}:${next}`,
        root,
        grantId,
        path: next,
      });
    }
  });

  const folder = resource?.status === 'ready' ? resource.value : undefined;
  return (
    <section className="grid min-w-0 gap-2" aria-label={t('browseWorkdirRegion')}>
      <div className="flex min-w-0 items-center gap-2">
        <Button
          size="icon-xs"
          variant="ghost"
          disabled={path === '.'}
          aria-label={t('parentDirectory')}
          onClick={up}
        >
          <ArrowUp aria-hidden="true" />
        </Button>
        <div className="min-w-0 flex-1">
          <PathText value={path === '.' ? t('workdirRoot') : path} copyable={false} />
        </div>
        <Button size="icon-xs" variant="ghost" aria-label={t('refreshDirectory')} onClick={refresh}>
          <RefreshCw aria-hidden="true" />
        </Button>
      </div>
      {resource?.status === 'loading' && <Spinner size="sm" aria-label={t('loadingDirectory')} />}
      {resource?.status === 'error' && (
        <Alert variant="destructive" title={t('openDirectoryFailed')} announce>
          {resource.error.message}
        </Alert>
      )}
      {folder?.entries.length === 0 && <Empty title={t('directoryEmpty')} density="compact" />}
      {folder?.truncated && (
        <p className="text-caption text-muted-foreground">{t('directoryTruncated')}</p>
      )}
      {folder && (
        <ul className="grid min-w-0 gap-0.5">
          {folder.entries.map((entry) => (
            <li key={entry.path} className="min-w-0 [&>button]:w-full [&>button]:justify-start">
              <Button
                size="sm"
                variant="ghost"
                data-kind={entry.kind}
                data-path={entry.path}
                onClick={open}
              >
                {entry.kind === 'directory' ? (
                  <Folder aria-hidden="true" />
                ) : (
                  <FileText aria-hidden="true" />
                )}
                <span className="truncate">{entry.name}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
});
