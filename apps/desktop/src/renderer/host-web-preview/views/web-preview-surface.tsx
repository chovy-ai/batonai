import { useService } from '@batonai/bedrock/di/react';
import { IHostWebPreviewService, type PreviewContent } from '@batonai/infra/host-web-preview';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  RefreshIcon,
  SharedTooltipTrigger,
} from '@batonai/ui/components';
import { ExternalLink, Globe2 } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import {
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  useRef,
  useState,
} from 'react';
import { desktopMessages } from '../../desktop-i18n';
import { normalizeWebPreviewUrl, useWebPreviewController } from './use-web-preview-controller';

const PRESETS = [
  { label: 'localhost:3000', url: 'http://localhost:3000' },
  { label: 'localhost:5173', url: 'http://localhost:5173' },
  { label: 'localhost:8080', url: 'http://localhost:8080' },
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
  const [draft, setDraft] = useState(url);
  const [focused, setFocused] = useState(false);

  const { previewContent, reload } = useWebPreviewController({
    webPreview,
    viewId,
    active,
    url,
    embeddedContent,
    slotRef,
  });

  const handleChange = usePersistCallback((e: ChangeEvent<HTMLInputElement>) =>
    setDraft(e.target.value),
  );
  const handleFocus = usePersistCallback(() => {
    setDraft(url);
    setFocused(true);
  });
  const handleBlur = usePersistCallback(() => setFocused(false));
  const handleSubmit = usePersistCallback((e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const next = normalizeWebPreviewUrl(draft);
    if (next) {
      onUrlChange?.(next);
      setFocused(false);
      inputRef.current?.blur();
    }
  });
  const handleKeyDown = usePersistCallback((e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setDraft(url);
      setFocused(false);
      e.currentTarget.blur();
    }
  });
  const handleOpenExternal = usePersistCallback(() => {
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  });
  const handlePresetClick = usePersistCallback((e: MouseEvent<HTMLButtonElement>) => {
    const presetUrl = e.currentTarget.dataset.presetUrl;
    if (presetUrl) {
      onUrlChange?.(presetUrl);
    }
  });

  return (
    <div data-slot="web-preview-surface" className="flex h-full min-h-0 flex-col bg-background">
      {!embeddedContent ? (
        <form
          onSubmit={handleSubmit}
          className="flex h-9 shrink-0 items-center gap-1 border-b border-border/60 bg-background px-2"
        >
          <SharedTooltipTrigger label={t('previewRefresh')} side="bottom">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              disabled={!url}
              aria-label={t('previewRefresh')}
              onClick={reload}
            >
              <RefreshIcon className="size-3.5" />
            </Button>
          </SharedTooltipTrigger>
          <InputGroup variant="ghost" className="h-7 flex-1">
            <InputGroupAddon align="inline-start">
              <Globe2 className="size-3.5 text-muted-foreground" aria-hidden />
            </InputGroupAddon>
            <InputGroupInput
              ref={inputRef}
              size="sm"
              value={focused ? draft : url}
              onChange={handleChange}
              onFocus={handleFocus}
              onBlur={handleBlur}
              onKeyDown={handleKeyDown}
              placeholder={t('previewUrlPlaceholder')}
              aria-label={t('previewUrlPlaceholder')}
              spellCheck={false}
            />
            {url && !focused ? (
              <InputGroupAddon align="inline-end">
                <SharedTooltipTrigger label={t('previewOpenExternal')} side="bottom">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={t('previewOpenExternal')}
                    onClick={handleOpenExternal}
                  >
                    <ExternalLink className="size-3.5" aria-hidden />
                  </Button>
                </SharedTooltipTrigger>
              </InputGroupAddon>
            ) : null}
          </InputGroup>
        </form>
      ) : null}
      {previewContent ? (
        <div
          ref={slotRef}
          data-slot="web-preview-viewport"
          className="min-h-0 flex-1 bg-background"
        />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
          <div className="flex size-10 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground">
            <Globe2 className="size-5" aria-hidden />
          </div>
          <div className="flex max-w-xs flex-col gap-1">
            <h3 className="text-sm font-medium text-foreground">{t('previewEmptyTitle')}</h3>
            <p className="text-xs text-muted-foreground">{t('previewEmptyDescription')}</p>
          </div>
          <div className="flex flex-col items-center gap-2">
            <span className="text-2xs font-medium text-muted-foreground">
              {t('previewQuickLaunch')}
            </span>
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {PRESETS.map((preset) => (
                <Button
                  key={preset.url}
                  variant="outline"
                  size="xs"
                  data-preset-url={preset.url}
                  onClick={handlePresetClick}
                >
                  {preset.label}
                </Button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
