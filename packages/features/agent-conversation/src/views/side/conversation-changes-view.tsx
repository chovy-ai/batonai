import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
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
import { ConversationFileChanges } from './conversation-file-changes';

export const ConversationChangesView = observer(function ConversationChangesView({
  conversationId,
  path,
}: {
  readonly conversationId: string;
  readonly path?: string;
}) {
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
    <section className="grid min-w-0 gap-3" aria-label="会话变更">
      {resources?.error && (
        <Alert
          variant="destructive"
          title="无法加载文件变更"
          action={
            <Button size="xs" variant="outline" onClick={retry}>
              重试
            </Button>
          }
        >
          {resources.error.message}
        </Alert>
      )}
      {!chosen && resources?.loading && <Spinner size="sm" aria-label="正在读取变更" />}
      {!chosen && !resources?.loading && !resources?.error && (
        <Empty title="暂无文件变更" density="compact" />
      )}
      {resources?.incomplete && (
        <Alert variant="info" title="变更记录可能不完整">
          当前只显示已记录的文件变更。
        </Alert>
      )}
      <ConversationChangeList files={listItems} selectedPath={chosen} onSelectPath={selectFile} />
      {chosen && (
        <ConversationFileChanges
          key={chosen}
          conversationId={conversationId}
          path={chosen}
          expanded
        />
      )}
    </section>
  );
});
