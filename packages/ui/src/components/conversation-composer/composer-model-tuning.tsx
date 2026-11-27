import { memo, type RefObject, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ChevronRight } from '../../icons';
import { ChoiceList } from '../choice-list/choice-list';
import { Popover } from '../popover/popover';
import type { ComposerModelOption, ComposerSelection } from './conversation-composer-types';

export const ComposerModelTuning = memo(function ComposerModelTuning({
  effortRef,
  model,
  effort,
  contextWindows,
  onSelectEffort,
  onSelectContextWindow,
}: {
  effortRef: RefObject<HTMLDivElement | null>;
  model?: ComposerModelOption;
  effort?: string;
  contextWindows?: ComposerSelection;
  onSelectEffort: (effort: string) => void;
  onSelectContextWindow: (contextWindow: string) => void;
}) {
  const t = useTranslator(uiMessages);
  const [contextOpen, setContextOpen] = useState(false);
  const levels = useMemo(
    () =>
      model?.efforts?.map((level) => ({
        ...level,
        label:
          level.value === model.defaultEffort
            ? t('defaultSuffix', { label: level.label })
            : level.label,
      })) ?? [],
    [model, t],
  );
  const contextWindowOptions = useMemo(
    () =>
      contextWindows?.options.map((item) => ({
        value: item.value,
        label: item.label,
        disabled: item.disabled,
      })) ?? [],
    [contextWindows],
  );
  const pickContextWindow = usePersistCallback((nextWindow: string) => {
    onSelectContextWindow(nextWindow);
    setContextOpen(false);
  });

  const currentContextWindow = contextWindows?.options.find(
    (item) => item.value === contextWindows.value,
  );
  const currentContextWindowLabel =
    contextWindows?.selectedLabel ??
    currentContextWindow?.selectedLabel ??
    currentContextWindow?.label ??
    '';

  const shortModelLabel = model?.label.replace(/^Claude\s+/i, '');

  return (
    <div
      ref={effortRef}
      className="relative flex min-w-0 flex-col before:absolute before:inset-x-0 before:top-0 before:h-px before:ring-shadow-divider @md:before:inset-y-0 @md:before:right-auto @md:before:h-auto @md:before:w-px"
    >
      {levels.length > 0 ? (
        <ChoiceList
          label={t('composerReasoningEffort')}
          meta={shortModelLabel}
          density="compact"
          headerDivider
          options={levels}
          value={effort ?? ''}
          onValueChange={onSelectEffort}
        />
      ) : (
        <p className="px-3 py-2.5 text-caption text-muted-foreground">
          {t('composerNoAdjustableEffort')}
        </p>
      )}
      {contextWindows && contextWindowOptions.length > 0 && (
        <div className="relative mt-auto before:absolute before:inset-x-0 before:top-0 before:h-px before:ring-shadow-divider">
          <Popover
            label={t('composerContextWindow')}
            side="right"
            align="end"
            padding="none"
            open={contextOpen}
            onOpenChange={setContextOpen}
            trigger={
              <button
                type="button"
                data-slot="composer-context-window-trigger"
                disabled={contextWindows.disabled}
                className="flex h-12 w-full items-center justify-between gap-2 px-3 py-1.5 text-start motion-safe:transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50"
              >
                <span className="grid min-w-0 gap-0.5 -translate-y-[0.5px]">
                  <span className="truncate text-interaction leading-3 text-muted-foreground">
                    {t('composerContextWindow')}
                  </span>
                  <span className="truncate text-caption font-medium text-foreground">
                    {currentContextWindowLabel}
                  </span>
                </span>
                <ChevronRight
                  size={12}
                  aria-hidden="true"
                  className="shrink-0 text-muted-foreground"
                />
              </button>
            }
          >
            <div className="w-44 p-1">
              <ChoiceList
                label={t('composerContextWindow')}
                density="compact"
                options={contextWindowOptions}
                value={contextWindows.value}
                onValueChange={pickContextWindow}
              />
            </div>
          </Popover>
        </div>
      )}
    </div>
  );
});
