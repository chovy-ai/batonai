import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Alert,
  Button,
  Collapsible,
  DiffViewer,
  PathText,
  Select,
  Skeleton,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { useConversationCapabilities } from '../conversation-capabilities-context';
import { conversationMessages } from '../i18n';
import { FileChangeFooter } from './conversation-file-change-footer';

interface ConversationFileChangesProps {
  readonly conversationId: string;
  readonly path: string;
  readonly expanded?: boolean;
}

const changeTypeKeys = {
  add: 'changeKindAdd',
  delete: 'changeKindDelete',
  update: 'changeKindUpdate',
  move: 'changeKindMove',
} as const;

function resolveEditorPath(path: string, cwd?: string): string {
  if (path.startsWith('/') || !cwd) {
    return path;
  }
  return `${cwd.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

export const ConversationFileChanges = observer(function ConversationFileChanges({
  conversationId,
  path,
  expanded,
}: ConversationFileChangesProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const { onOpenInEditor } = useConversationCapabilities();
  const resources = service.resources(conversationId);
  const cwd =
    service.list.summaries.get(conversationId)?.cwd ??
    service.conversation(conversationId)?.summary?.cwd;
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
  const [copied, setCopied] = useState(false);
  const selected = revisions.find(({ revision }) => revision === selectedRevision) ?? revisions[0];
  const preview = selected && resources?.changes.get(selected.revision);

  useEffect(() => {
    if (expanded && selected?.change.hasDiff && !preview) {
      service.previewChange(conversationId, selected.seq, selected.change.index);
    }
  }, [conversationId, expanded, preview, selected, service]);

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
  const handleOpenInEditor = usePersistCallback(() => {
    if (onOpenInEditor) {
      onOpenInEditor(resolveEditorPath(path, cwd));
    }
  });
  const options = useMemo(
    () =>
      revisions.map(({ revision, change }, index) => ({
        value: revision,
        label:
          index === 0
            ? t('changeLatestRevision', { kind: t(changeTypeKeys[change.kind]) })
            : t('changeVersionRevision', {
                version: revisions.length - index,
                kind: t(changeTypeKeys[change.kind]),
              }),
      })),
    [revisions, t],
  );

  const patch = selected?.change.hasDiff
    ? preview?.status === 'ready'
      ? preview.value.diff
      : previousPatch
    : undefined;

  const handleCopyPatch = usePersistCallback(() => {
    if (!patch || typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    void navigator.clipboard.writeText(patch).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    });
  });

  if (!selected) {
    return null;
  }

  const content = (
    <div className="grid min-w-0 gap-2">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <PathText value={path} copyable={false} />
        </div>
        {options.length > 1 && (
          <Select
            aria-label={t('changeRevisionAria')}
            size="sm"
            options={options}
            value={selected.revision}
            onValueChange={select}
          />
        )}
      </div>
      {selected.change.movePath && (
        <p className="text-caption">{t('changeMovedTo', { path: selected.change.movePath })}</p>
      )}
      {selected.change.status !== 'completed' && (
        <Alert variant="info" title={t('changeUnconfirmed')} />
      )}
      {selected.change.evidence === 'workspace' && (
        <Alert variant="info" title={t('changeObservedWorkspace')} />
      )}
      {preview?.status === 'loading' && <Skeleton shape="block" />}
      {preview?.status === 'error' && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-caption text-destructive">
            {preview.error.message}
          </p>
          <Button size="xs" variant="outline" onClick={retry}>
            {t('retryPreview')}
          </Button>
        </div>
      )}
      {patch && <DiffViewer patch={patch} />}
      {!selected.change.hasDiff && (
        <p className="text-caption text-muted-foreground">{t('changeNoDiff')}</p>
      )}
      <FileChangeFooter
        hasEditorAction={Boolean(onOpenInEditor)}
        hasPatch={Boolean(patch)}
        copied={copied}
        onOpenInEditor={handleOpenInEditor}
        onCopyPatch={handleCopyPatch}
      />
    </div>
  );
  return expanded ? (
    content
  ) : (
    <Collapsible title={path} appearance="plain" onOpenChange={open}>
      {content}
    </Collapsible>
  );
});
