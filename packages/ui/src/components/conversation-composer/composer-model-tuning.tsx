import { memo, type RefObject, useMemo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ChoiceList } from '../choice-list/choice-list';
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

  const shortModelLabel = model?.label.replace(/^Claude\s+/i, '');

  return (
    <div
      ref={effortRef}
      className="flex min-w-0 flex-col border-t border-divider @md:border-t-0 @md:border-l"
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
        <div className="mt-auto border-t border-divider">
          <ChoiceList
            label={t('composerContextWindow')}
            density="compact"
            options={contextWindowOptions}
            value={contextWindows.value}
            onValueChange={onSelectContextWindow}
          />
        </div>
      )}
    </div>
  );
});
