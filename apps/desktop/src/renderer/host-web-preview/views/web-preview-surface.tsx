import { useService } from '@batonai/bedrock/di/react';
import { IHostWebPreviewService, type PreviewContent } from '@batonai/infra/host-web-preview';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { PreviewChromeRow, PreviewEmptyState } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo, useRef } from 'react';
import { desktopMessages } from '../../desktop-i18n';
import { normalizeWebPreviewUrl, useWebPreviewController } from './use-web-preview-controller';

const PRESETS = [
  { label: 'localhost:3000', url: 'http://localhost:3000', description: 'Local web server' },
  { label: 'localhost:5173', url: 'http://localhost:5173', description: 'Vite dev server' },
  { label: 'localhost:8080', url: 'http://localhost:8080', description: 'Local HTTP server' },
] as const;

export interface WebPreviewSurfaceProps {
  readonly viewId: string;
  readonly active: boolean;
  readonly url?: string;
  readonly embeddedContent?: PreviewContent;
  readonly onUrlChange?: (url: string) => void;
}

export const WebPreviewSurface = observer(function WebPreviewSurface({
  viewId,
  active,
  url = '',
  embeddedContent,
  onUrlChange,
}: WebPreviewSurfaceProps) {
  const webPreview = useService(IHostWebPreviewService);
  const t = useTranslator(desktopMessages);
  const slotRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const { previewContent, reload } = useWebPreviewController({
    webPreview,
    viewId,
    active,
    url,
    embeddedContent,
    slotRef,
  });

  const chromeLabels = useMemo(
    () => ({
      urlPlaceholder: t('previewUrlPlaceholder'),
      refresh: t('previewRefresh'),
      openExternal: t('previewOpenExternal'),
      back: t('navBack'),
      forward: t('navForward'),
    }),
    [t],
  );

  const emptyLabels = useMemo(
    () => ({
      title: t('previewEmptyTitle'),
      description: t('previewEmptyDescription'),
      quickLaunch: t('previewQuickLaunch'),
    }),
    [t],
  );

  const handleSubmitUrl = usePersistCallback((raw: string) => {
    const next = normalizeWebPreviewUrl(raw);
    if (next) {
      onUrlChange?.(next);
    }
  });

  const handleOpenExternal = usePersistCallback(() => {
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  });

  const handleSelectPreset = usePersistCallback((presetUrl: string) => {
    onUrlChange?.(presetUrl);
  });

  return (
    <div data-slot="web-preview-surface" className="flex h-full min-h-0 flex-col bg-background">
      {!embeddedContent ? (
        <PreviewChromeRow
          url={url}
          urlInputRef={inputRef}
          labels={chromeLabels}
          onSubmitUrl={handleSubmitUrl}
          onRefresh={reload}
          onOpenExternal={handleOpenExternal}
        />
      ) : null}
      {previewContent ? (
        <div
          ref={slotRef}
          data-slot="web-preview-viewport"
          className="min-h-0 flex-1 bg-background"
        />
      ) : (
        <PreviewEmptyState
          presets={PRESETS}
          labels={emptyLabels}
          onSelectUrl={handleSelectPreset}
        />
      )}
    </div>
  );
});
