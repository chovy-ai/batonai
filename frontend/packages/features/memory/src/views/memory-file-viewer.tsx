import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Spinner, Textarea } from '@batonai/ui/components';
import { Check, RotateCcw, Trash2 } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, useEffect, useState } from 'react';
import { IMemoryService, MEMORY_INDEX_PATH } from '../memory/contract/memory.interface';
import { MemoryCreateForm } from './memory-create-form';
import { formatMemoryTime } from './memory-format';
import { memoryMessages } from './memory-i18n';

export interface MemoryFileViewerProps {
  readonly creating: boolean;
  readonly onFinishCreate: () => void;
}

export const MemoryFileViewer = observer(function MemoryFileViewer({
  creating,
  onFinishCreate,
}: MemoryFileViewerProps) {
  const memory = useService(IMemoryService);
  const t = useTranslator(memoryMessages);
  const { model } = memory;

  const [draftDoc, setDraftDoc] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const entry = model.selectedEntry;

  useEffect(() => {
    setDraftDoc(entry?.document ?? entry?.body ?? '');
    setSavedNotice(false);
  }, [entry?.document, entry?.body]);

  const handleDraftChange = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    setDraftDoc(event.target.value);
    setSavedNotice(false);
  });

  const handleSave = usePersistCallback(() => {
    if (!entry || entry.path === MEMORY_INDEX_PATH) {
      return;
    }
    void memory.saveDocument(entry.path, draftDoc).then((ok) => {
      if (ok) {
        setSavedNotice(true);
      }
    });
  });

  const handleDelete = usePersistCallback(() => {
    if (!entry || entry.path === MEMORY_INDEX_PATH) {
      return;
    }
    void memory.deleteEntry(entry.path);
  });

  const handleRestore = usePersistCallback(() => {
    if (!model.selectedTrashPath) {
      return;
    }
    void memory.restoreTrash(model.selectedTrashPath);
  });

  if (creating) {
    return <MemoryCreateForm onFinish={onFinishCreate} />;
  }

  if (model.loadingDocument) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner className="size-5 text-muted-foreground" />
      </div>
    );
  }

  if (!entry) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-xs text-muted-foreground">
        {t('selectFilePrompt')}
      </div>
    );
  }

  const isIndex = entry.path === MEMORY_INDEX_PATH;
  const isTrash = model.viewMode === 'trash';
  const readOnly = isIndex || isTrash;
  const originalDoc = entry.document || entry.body;
  const dirty = !readOnly && draftDoc !== originalDoc;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border/60 px-4 py-2.5">
        <div className="min-w-0">
          <div className="truncate text-xs font-semibold">{entry.title || entry.path}</div>
          <div className="truncate font-mono text-2xs text-muted-foreground">
            {entry.path}
            {entry.updatedAt
              ? ` · ${t('updatedAt', { time: formatMemoryTime(entry.updatedAt) })}`
              : ''}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {isTrash ? (
            <Button size="sm" variant="default" disabled={model.mutating} onClick={handleRestore}>
              <RotateCcw className="size-3.5" aria-hidden />
              <span>{t('restore')}</span>
            </Button>
          ) : !isIndex ? (
            <>
              <Button size="sm" variant="outline" disabled={model.mutating} onClick={handleDelete}>
                <Trash2 className="size-3.5" aria-hidden />
                <span>{t('delete')}</span>
              </Button>
              <Button
                size="sm"
                variant="default"
                disabled={model.mutating || !dirty}
                onClick={handleSave}
              >
                <Check className="size-3.5" aria-hidden />
                <span>{savedNotice && !dirty ? t('saved') : t('save')}</span>
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {isIndex ? (
        <div className="shrink-0 border-b border-border/60 bg-muted/30 px-4 py-1.5 text-2xs text-muted-foreground">
          {t('indexReadOnlyHint')}
        </div>
      ) : null}

      <div className="min-h-0 flex-1 p-4">
        {readOnly ? (
          <pre className="h-full overflow-auto whitespace-pre-wrap rounded-md border border-border/60 bg-muted/20 p-3 font-mono text-xs leading-relaxed">
            {originalDoc}
          </pre>
        ) : (
          <Textarea
            value={draftDoc}
            onChange={handleDraftChange}
            className="h-full min-h-64 resize-none font-mono text-xs leading-relaxed"
          />
        )}
      </div>
    </div>
  );
});
