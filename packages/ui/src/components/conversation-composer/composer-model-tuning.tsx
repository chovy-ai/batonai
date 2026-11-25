import { memo, type RefObject, useMemo } from 'react';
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
  const levels = useMemo(
    () =>
      model?.efforts?.map((level) => ({
        ...level,
        label: level.value === model.defaultEffort ? `${level.label}（默认）` : level.label,
      })) ?? [],
    [model],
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

  return (
    <div
      ref={effortRef}
      className="flex min-w-0 flex-col border-t border-divider p-1 pt-3 @md:border-t-0 @md:border-l"
    >
      {levels.length > 0 ? (
        <ChoiceList
          label="推理强度"
          options={levels}
          value={effort ?? ''}
          onValueChange={onSelectEffort}
        />
      ) : (
        <p className="px-2 text-caption text-muted-foreground">此模型没有可调的推理强度</p>
      )}
      {contextWindows && contextWindowOptions.length > 0 && (
        <div className="mt-2 border-t border-divider pt-2">
          <ChoiceList
            label="上下文档位"
            options={contextWindowOptions}
            value={contextWindows.value}
            onValueChange={onSelectContextWindow}
          />
        </div>
      )}
    </div>
  );
});
