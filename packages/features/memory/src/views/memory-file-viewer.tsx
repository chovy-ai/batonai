import { useService } from '@batonai/bedrock/di/react';
import { cn, usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  MarkdownContent,
  ScrollArea,
  Spinner,
} from '@batonai/ui/components';
import { Check, Copy, FileText } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { IMemoryService } from '../memory/memory.interface';
import { formatMemoryBytes, formatMemoryTime } from './memory-format';
import { memoryMessages } from './memory-i18n';

function renderMemoryFileBody(
  file: { readonly binary: boolean; readonly content: string },
  showRenderedMarkdown: boolean,
  binaryNotice: string,
) {
  if (file.binary) {
    return (
      <div className="rounded-md border border-border/70 bg-muted/40 p-4 text-xs text-muted-foreground">
        {binaryNotice}
      </div>
    );
  }
  if (showRenderedMarkdown) {
    return <MarkdownContent text={file.content} allowRawHtml={false} />;
  }
  return (
    <pre className="font-mono text-xs leading-relaxed whitespace-pre-wrap break-words text-foreground">
      {file.content}
    </pre>
  );
}

export const MemoryFileViewer = observer(function MemoryFileViewer() {
  const memory = useService(IMemoryService);
  const t = useTranslator(memoryMessages);
  const [rawMode, setRawMode] = useState(false);
  const [copied, setCopied] = useState(false);

  const file = memory.model.fileContent;
  const fullPath =
    file && memory.model.currentRoot ? `${memory.model.currentRoot}/${file.path}` : '';

  const handleCopyPath = usePersistCallback(() => {
    if (!fullPath || typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    void navigator.clipboard.writeText(fullPath).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  });

  const handleShowRendered = usePersistCallback(() => setRawMode(false));
  const handleShowRaw = usePersistCallback(() => setRawMode(true));

  if (memory.model.loadingFileContent) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner className="size-5 text-muted-foreground" />
      </div>
    );
  }

  if (!file) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FileText className="size-5" />
            </EmptyMedia>
            <EmptyTitle>{t('selectFileTitle')}</EmptyTitle>
            <EmptyDescription>{t('selectFileDescription')}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    );
  }

  const isMarkdown = /\.(?:md|mdx|markdown)$/i.test(file.path);
  const showRenderedMarkdown = !file.binary && isMarkdown && !rawMode;
  const showCodeSurface = !file.binary && !showRenderedMarkdown;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border/60 bg-background px-4 py-2">
        <div className="min-w-0">
          <div className="truncate font-mono text-xs font-medium text-foreground">{file.path}</div>
          <div className="flex items-center gap-2 text-2xs text-muted-foreground">
            <span>{formatMemoryBytes(file.size)}</span>
            <span>·</span>
            <span>{formatMemoryTime(file.updatedAt)}</span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {isMarkdown && !file.binary ? (
            <>
              <Button
                variant={rawMode ? 'ghost' : 'secondary'}
                size="xs"
                onClick={handleShowRendered}
              >
                {t('viewRendered')}
              </Button>
              <Button variant={rawMode ? 'secondary' : 'ghost'} size="xs" onClick={handleShowRaw}>
                {t('viewRaw')}
              </Button>
            </>
          ) : null}
          {fullPath ? (
            <Button variant="ghost" size="xs" onClick={handleCopyPath}>
              {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              <span>{copied ? t('copiedPath') : t('copyPath')}</span>
            </Button>
          ) : null}
        </div>
      </div>

      <ScrollArea className={cn('min-h-0 flex-1', showCodeSurface && 'bg-code')}>
        <div className="p-5">
          {renderMemoryFileBody(file, showRenderedMarkdown, t('binaryNotice'))}
        </div>
      </ScrollArea>
    </div>
  );
});
