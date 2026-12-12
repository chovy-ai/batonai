import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, ImageLightbox, SharedTooltipTrigger, Toggle } from '@batonai/ui/components';
import {
  Check,
  ChevronRight,
  Code2,
  Copy,
  Eye,
  Folder,
  PanelLeft,
  WrapText,
} from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type MouseEvent, type ReactNode, useMemo, useState } from 'react';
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
  const { content, loading, error, segments, lines } = useWorkspaceFilePreview(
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
  const handleCrumbClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const target = event.currentTarget.dataset.crumbPath;
    if (target !== undefined) {
      onNavigateDirectory(target);
    }
  });
  const handleOpenLightbox = usePersistCallback(() => setLightboxOpen(true));
  const handleCloseLightbox = usePersistCallback(() => setLightboxOpen(false));
  const mdLabel = markdownSource ? t('filePreviewMode') : t('fileSourceMode');

  return (
    <div data-slot="workspace-file-preview" className="flex h-full min-h-0 flex-col bg-background">
      <div className="flex h-9 shrink-0 items-center justify-between gap-1.5 border-b border-border/60 px-2">
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          <SharedTooltipTrigger label={t('fileToggleTree')} side="bottom">
            <Toggle
              variant="ghost"
              size="xs"
              pressed={treeOpen}
              aria-label={t('fileToggleTree')}
              onPressedChange={onToggleTree}
            >
              <PanelLeft className="size-3.5" aria-hidden />
            </Toggle>
          </SharedTooltipTrigger>
          {segments.map((seg, idx) => (
            <div key={seg.path || 'root'} className="flex shrink-0 items-center gap-0.5 text-xs">
              {idx > 0 ? (
                <ChevronRight className="size-3 text-muted-foreground/60" aria-hidden />
              ) : null}
              {seg.isFile ? (
                <span className="max-w-40 truncate px-1 font-medium text-foreground">
                  {seg.label}
                </span>
              ) : (
                <Button
                  variant="ghost"
                  size="xs"
                  data-crumb-path={seg.path}
                  onClick={handleCrumbClick}
                  className="h-6 px-1.5 text-muted-foreground"
                >
                  {idx === 0 ? <Folder className="size-3" aria-hidden /> : null}
                  <span className="max-w-28 truncate">{seg.label}</span>
                </Button>
              )}
            </div>
          ))}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {isMarkdown && content?.kind === 'text' ? (
            <SharedTooltipTrigger label={mdLabel} side="bottom">
              <Toggle
                variant="ghost"
                size="xs"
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
          {showWrap ? (
            <SharedTooltipTrigger label={t('fileWordWrap')} side="bottom">
              <Toggle
                variant="ghost"
                size="xs"
                pressed={wordWrap}
                aria-label={t('fileWordWrap')}
                onPressedChange={setWordWrap}
              >
                <WrapText className="size-3.5" aria-hidden />
              </Toggle>
            </SharedTooltipTrigger>
          ) : null}
          <SharedTooltipTrigger
            label={copied ? t('fileCopiedPath') : t('fileCopyPath')}
            side="bottom"
          >
            <Button
              variant="ghost"
              size="icon-xs"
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
        </div>
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {treeOpen && treeSlot ? (
          <div className="w-56 shrink-0 border-r border-border/60">{treeSlot}</div>
        ) : null}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {content?.kind === 'text' && content.truncated ? (
            <div className="shrink-0 border-b border-warning/30 bg-warning/10 px-3 py-1 text-2xs text-warning-foreground">
              {t('fileTruncatedBanner')}
            </div>
          ) : null}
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
      </div>
      <ImageLightbox images={lightboxImages} initialIndex={0} onClose={handleCloseLightbox} />
    </div>
  );
});
