import { memo, type RefObject, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Check } from '../../icons';
import { ChoiceList } from '../choice-list/choice-list';
import { Popover } from '../popover/popover';
import type { ComposerModelOption, ComposerSelection } from './conversation-composer-types';

const EMPTY_EFFORT_LEVELS: NonNullable<ComposerModelOption['efforts']> = [];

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
  const levels = model?.efforts ?? EMPTY_EFFORT_LEVELS;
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
      className="relative flex min-w-0 flex-col [&_[data-slot=choice-list]>div:first-child]:h-9.5 [&_[data-slot=choice-list]>div:first-child]:px-3.5 [&_[data-slot=choice-list]>div:first-child>span:first-child]:text-stream-action [&_[data-slot=choice-list]>div:first-child>span:first-child]:font-medium [&_[data-slot=choice-list]>div:first-child>span:last-child]:text-stream-timestamp [&_[data-slot=choice-list]>div:last-child]:px-1.5 [&_[data-slot=choice-list]>div:last-child]:py-1.5 [&_[data-slot=choice-list]>div:last-child]:gap-0.75 [&_[role=radio]]:h-6.25 [&_[role=radio]>span]:-translate-y-[0.5px] [&_[role=radio]]:text-stream-action [&_[role=radio]_svg]:size-3.5 before:absolute before:inset-x-0 before:top-0 before:h-px before:ring-shadow-divider @md:before:inset-y-0 @md:before:right-auto @md:before:h-auto @md:before:w-px"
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
        <div className="relative mt-auto h-15.5 px-1.5 pt-1.5 before:absolute before:inset-x-0 before:top-0 before:h-px before:ring-shadow-divider">
          <p className="h-5 px-2 text-stream-timestamp leading-5 text-muted-foreground">
            {t('composerContextWindow')}
          </p>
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
                className="flex h-6.5 w-full items-center justify-between gap-2 rounded-md bg-selection-soft px-2 text-start motion-safe:transition-colors hover:bg-selection outline-none disabled:pointer-events-none disabled:opacity-50"
              >
                <span className="min-w-0 -translate-y-[0.5px] truncate text-stream-action font-medium text-foreground">
                  {currentContextWindowLabel}
                </span>
                <Check size={14} aria-hidden="true" className="shrink-0 text-foreground" />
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
