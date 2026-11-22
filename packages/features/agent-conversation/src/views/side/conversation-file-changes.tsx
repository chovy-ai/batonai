import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Alert, Button, Collapsible, DiffViewer, Select, Skeleton } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';

interface ConversationFileChangesProps {
  readonly conversationId: string;
  readonly path: string;
  readonly expanded?: boolean;
}

const changeTypes = { add: '新增', delete: '删除', update: '修改', move: '移动' } as const;

export const ConversationFileChanges = observer(function ConversationFileChanges({
  conversationId,
  path,
  expanded,
}: ConversationFileChangesProps) {
  const service = useService(IAgentConversationService);
  const resources = service.resources(conversationId);
  const entries = resources?.entries;
  const revisions = useMemo(
    () =>
      (entries ?? []).flatMap((entry) =>
        entry.kind === 'change' && entry.change.path === path
          ? [{ ...entry, revision: `${entry.seq}:${entry.change.index}` }]
          : [],
      ),
    [entries, path],
  );
  const [selectedRevision, selectRevision] = useState<string>();
  const [previousPatch, setPreviousPatch] = useState<string>();
  const selected = revisions.find(({ revision }) => revision === selectedRevision) ?? revisions[0];
  const preview = selected && resources?.changes.get(selected.revision);
  const open = usePersistCallback((visible: boolean) => {
    if (visible && selected?.change.hasDiff && !preview) {
      service.previewChange(conversationId, selected.seq, selected.change.index);
    }
  });
  const select = usePersistCallback((next: string) => {
    if (preview?.status === 'ready' && preview.value.diff) {
      setPreviousPatch(preview.value.diff);
    }
    selectRevision(next);
    const chosen = revisions.find(({ revision }) => revision === next);
    if (chosen?.change.hasDiff && !resources?.changes.has(next)) {
      service.previewChange(conversationId, chosen.seq, chosen.change.index);
    }
  });
  const retry = usePersistCallback(() => {
    if (selected) {
      service.previewChange(conversationId, selected.seq, selected.change.index);
    }
  });
  const options = useMemo(
    () =>
      revisions.map(({ revision, change }, index) => ({
        value: revision,
        label:
          index === 0
            ? `最新版本 · ${changeTypes[change.kind]}`
            : `版本 ${revisions.length - index} · ${changeTypes[change.kind]}`,
      })),
    [revisions],
  );
  if (!selected) {
    return null;
  }

  const patch = selected.change.hasDiff
    ? preview?.status === 'ready'
      ? preview.value.diff
      : previousPatch
    : undefined;
  const content = (
    <div className="grid min-w-0 gap-2">
      <Select
        aria-label="变更版本"
        options={options}
        value={selected.revision}
        onValueChange={select}
      />
      {selected.change.movePath && <p className="text-caption">移至 {selected.change.movePath}</p>}
      {selected.change.status !== 'completed' && (
        <Alert variant="info" title="运行器未确认此文件改动已完成" />
      )}
      {selected.change.evidence === 'workspace' && (
        <Alert variant="info" title="回合期间观察到的工作目录变更" />
      )}
      {preview?.status === 'loading' && <Skeleton shape="block" />}
      {preview?.status === 'error' && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-caption text-destructive">
            {preview.error.message}
          </p>
          <Button size="xs" variant="outline" onClick={retry}>
            重试预览
          </Button>
        </div>
      )}
      {patch && <DiffViewer patch={patch} />}
      {!selected.change.hasDiff && (
        <p className="text-caption text-muted-foreground">这个版本没有可显示的 Diff</p>
      )}
    </div>
  );
  return expanded ? (
    content
  ) : (
    <Collapsible
      title={path}
      appearance="plain"
      onOpenChange={open}
      summary={
        <span className="text-caption text-muted-foreground">{revisions.length} 个版本</span>
      }
    >
      {content}
    </Collapsible>
  );
});
