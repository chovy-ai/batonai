import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Alert,
  Button,
  type ConversationChangeFile,
  ConversationChangeList,
  Empty,
  Spinner,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { compactWorkdir, countDiffLines, pathBasename } from '../conversation-presentation';
import { conversationMessages } from '../i18n';
import { ConversationFileChanges } from './conversation-file-changes';

export const ConversationChangesView = observer(function ConversationChangesView({
  conversationId,
  path,
}: {
  readonly conversationId: string;
  readonly path?: string;
}) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const resources = service.resources(conversationId);
  const entries = resources?.entries;

  const files = useMemo(() => {
    const seen = new Set<string>();
    const list: {
      path: string;
      kind: 'add' | 'delete' | 'update' | 'move';
      revisionKey: string;
      seq: number;
      index: number;
      hasDiff: boolean;
    }[] = [];
    for (const entry of entries ?? []) {
      if (entry.kind !== 'change' || seen.has(entry.change.path)) {
        continue;
      }
      seen.add(entry.change.path);
      list.push({
        path: entry.change.path,
        kind: entry.change.kind,
        revisionKey: `${entry.seq}:${entry.change.index}`,
        seq: entry.seq,
        index: entry.change.index,
        hasDiff: entry.change.hasDiff,
      });
    }
    return list;
  }, [entries]);

  const listItems = useMemo<readonly ConversationChangeFile[]>(
    () =>
      files.map((file) => {
        const preview = resources?.changes.get(file.revisionKey);
        const stats = preview?.status === 'ready' ? countDiffLines(preview.value.diff) : undefined;
        const directory = file.path.includes('/')
          ? compactWorkdir(file.path.slice(0, file.path.lastIndexOf('/')))
          : undefined;
        return {
          path: file.path,
          name: pathBasename(file.path),
          directory,
          kind: file.kind,
          additions: stats?.additions,
          deletions: stats?.deletions,
        };
      }),
    [files, resources?.changes],
  );

  const chosen = path && files.some((item) => item.path === path) ? path : files[0]?.path;
  const retry = usePersistCallback(() => service.loadResources(conversationId));
  const selectFile = usePersistCallback((nextPath: string) => {
    service.activateSideTab(conversationId, { key: 'changes', kind: 'changes', path: nextPath });
    const item = files.find((entry) => entry.path === nextPath);
    if (item?.hasDiff && !resources?.changes.has(item.revisionKey)) {
      service.previewChange(conversationId, item.seq, item.index);
    }
  });

  return (
    <section className="grid min-w-0 gap-3" aria-label={t('sideChangesRegion')}>
      {resources?.error && (
        <Alert
          variant="destructive"
          title={t('loadChangesFailed')}
          action={
            <Button size="xs" variant="outline" onClick={retry}>
              {t('retry')}
            </Button>
          }
        >
          {resources.error.message}
        </Alert>
      )}
      {!chosen && resources?.loading && <Spinner size="sm" aria-label={t('loadingChanges')} />}
      {!chosen && !resources?.loading && !resources?.error && (
        <Empty title={t('noFileChanges')} density="compact" />
      )}
      {resources?.incomplete && (
        <Alert variant="info" title={t('changesIncompleteTitle')}>
          {t('changesIncompleteDesc')}
        </Alert>
      )}
      <ConversationChangeList files={listItems} selectedPath={chosen} onSelectPath={selectFile} />
      {chosen && (
        <div className="min-w-0 px-3">
          <ConversationFileChanges
            key={chosen}
            conversationId={conversationId}
            path={chosen}
            expanded
          />
        </div>
      )}
    </section>
  );
});
