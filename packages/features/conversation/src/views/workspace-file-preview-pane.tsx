import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  FileBreadcrumbs,
  ImageLightbox,
  SharedTooltipTrigger,
  Toggle,
} from '@batonai/ui/components';
import { Check, Code2, Copy, Eye, FolderTree, TextWrap } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type ReactNode, useMemo, useState } from 'react';
import { IConversationService } from '../conversation/conversation.interface';
import { conversationMessages } from './conversation-i18n';
import { useWorkspaceFilePreview } from './use-workspace-file-preview';
import { WorkspaceFilePreviewBody } from './workspace-file-preview-body';

export type WorkspaceFileWebContent =
  | { readonly kind: 'html'; readonly value: string }
  | { readonly kind: 'pdf'; readonly value: ArrayBuffer; readonly name: string };

export interface WorkspaceFilePreviewPaneProps {
  readonly filePath: string;
  readonly grantId?: string;
  readonly treeOpen: boolean;
  readonly treeSlot?: ReactNode;
  readonly onToggleTree: () => void;
  readonly onNavigateDirectory: (path: string) => void;
  readonly renderWebPreview?: (content: WorkspaceFileWebContent) => ReactNode;
}

export const WorkspaceFilePreviewPane = observer(function WorkspaceFilePreviewPane({
  filePath,
  grantId,
  treeOpen,
  treeSlot,
  onToggleTree,
  onNavigateDirectory,
  renderWebPreview,
}: WorkspaceFilePreviewPaneProps) {
  const conversation = useService(IConversationService);
  const t = useTranslator(conversationMessages);
  const { content, loading, error, lines } = useWorkspaceFilePreview(
    conversation,
    filePath,
    grantId,
    t('filesRoot'),
  );
  const [wordWrap, setWordWrap] = useState(false);
  const [markdownSource, setMarkdownSource] = useState(false);
  const [copied, setCopied] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const isMarkdown = /\.(?:md|mdx|markdown)$/i.test(filePath);
  const showWrap = content?.kind === 'text' && (!isMarkdown || markdownSource);

  const lightboxImages = useMemo(
    () =>
      lightboxOpen && content?.kind === 'image' ? [{ src: content.url, alt: filePath }] : undefined,
    [content, filePath, lightboxOpen],
  );
  const handleCopyPath = usePersistCallback(() => {
    void navigator.clipboard?.writeText(filePath);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  });
  const handleOpenLightbox = usePersistCallback(() => setLightboxOpen(true));
  const handleCloseLightbox = usePersistCallback(() => setLightboxOpen(false));
  const mdLabel = markdownSource ? t('filePreviewMode') : t('fileSourceMode');

  return (
    <div data-slot="workspace-file-preview" className="flex h-full min-h-0 flex-col bg-background">
      <div className="flex h-10 min-h-10 shrink-0 items-center justify-between gap-1.5 border-b border-border/60 bg-background px-3">
        <FileBreadcrumbs
          currentPath={filePath}
          rootLabel={t('filesRoot')}
          ariaLabel={t('filesRoot')}
          onNavigate={onNavigateDirectory}
          className="min-w-0 flex-1"
        />
        <div className="flex shrink-0 items-center gap-0.5">
          {showWrap ? (
            <SharedTooltipTrigger label={t('fileWordWrap')} side="bottom">
              <Toggle
                variant="ghost"
                size="sm"
                pressed={wordWrap}
                aria-label={t('fileWordWrap')}
                onPressedChange={setWordWrap}
              >
                <TextWrap className="size-3.5" aria-hidden />
              </Toggle>
            </SharedTooltipTrigger>
          ) : null}
          {isMarkdown && content?.kind === 'text' ? (
            <SharedTooltipTrigger label={mdLabel} side="bottom">
              <Toggle
                variant="ghost"
                size="sm"
                pressed={markdownSource}
                aria-label={mdLabel}
                onPressedChange={setMarkdownSource}
              >
                {markdownSource ? (
                  <Eye className="size-3.5" aria-hidden />
                ) : (
                  <Code2 className="size-3.5" aria-hidden />
                )}
              </Toggle>
            </SharedTooltipTrigger>
          ) : null}
          <SharedTooltipTrigger
            label={copied ? t('fileCopiedPath') : t('fileCopyPath')}
            side="bottom"
          >
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t('fileCopyPath')}
              onClick={handleCopyPath}
            >
              {copied ? (
                <Check className="size-3.5 text-success-foreground" aria-hidden />
              ) : (
                <Copy className="size-3.5" aria-hidden />
              )}
            </Button>
          </SharedTooltipTrigger>
          <SharedTooltipTrigger label={t('fileToggleTree')} side="bottom">
            <Toggle
              variant="ghost"
              size="sm"
              pressed={treeOpen}
              aria-label={t('fileToggleTree')}
              onPressedChange={onToggleTree}
            >
              <FolderTree className="size-3.5" aria-hidden />
            </Toggle>
          </SharedTooltipTrigger>
        </div>
      </div>

      {content?.kind === 'text' && content.truncated ? (
        <div
          role="status"
          className="shrink-0 border-b border-warning/20 bg-warning-surface px-3 py-1.5 text-2xs text-warning-foreground"
        >
          {t('fileTruncatedBanner')}
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <WorkspaceFilePreviewBody
            filePath={filePath}
            content={content}
            lines={lines}
            loading={loading}
            error={error}
            isMarkdown={isMarkdown}
            markdownSource={markdownSource}
            wordWrap={wordWrap}
            loadingLabel={t('fileLoading')}
            lightboxLabel={t('fileOpenLightbox')}
            onOpenLightbox={handleOpenLightbox}
            renderWebPreview={renderWebPreview}
          />
        </div>
        {treeOpen && treeSlot ? (
          <aside className="w-60 shrink-0 border-l border-border/60 bg-background">
            {treeSlot}
          </aside>
        ) : null}
      </div>
      <ImageLightbox images={lightboxImages} initialIndex={0} onClose={handleCloseLightbox} />
    </div>
  );
});
