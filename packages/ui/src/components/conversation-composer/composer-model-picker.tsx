import { memo } from 'react';
import { Button } from '../button/button';
import { Popover } from '../popover/popover';
import { ComposerModelPanel } from './composer-model-panel';
import type { ComposerModelSelection } from './conversation-composer-types';

export const ComposerModelPicker = memo(function ComposerModelPicker({
  selection,
  disabled,
}: {
  selection: ComposerModelSelection;
  disabled?: boolean;
}) {
  const { providers, value } = selection;
  const provider = providers.find(({ id }) => id === value.providerId);
  const model = provider?.models.find(({ id }) => id === value.modelId);
  const effort =
    model?.efforts?.find((level) => level.value === value.effort) ??
    model?.efforts?.find((level) => level.value === model.defaultEffort) ??
    model?.efforts?.[0];
  const modelLabel = model ? (model.shortLabel ?? model.label) : '选择模型';
  const label = effort ? `${modelLabel} ${effort.label}` : modelLabel;
  const trigger = (
    <Button aria-label={`模型与推理强度 ${label}`} size="sm" variant="ghost" disabled={disabled}>
      {provider?.icon && (
        <span aria-hidden="true" className="flex size-4 shrink-0 items-center justify-center">
          {provider.icon}
        </span>
      )}
      <span className="truncate">{label}</span>
    </Button>
  );

  return (
    <div className="mr-0.5 min-w-0 max-w-full [&>button]:max-w-full [&>button]:gap-1.5 [&>button]:border [&>button]:border-transparent [&>button]:pl-0 [&>button]:pr-1.5 [&>button]:text-muted-foreground max-sm:[&>button]:text-caption">
      {disabled ? (
        trigger
      ) : (
        <Popover label="模型与推理强度" align="end" side="top" padding="none" trigger={trigger}>
          <ComposerModelPanel selection={selection} model={model} effort={effort?.value} />
        </Popover>
      )}
    </div>
  );
});
