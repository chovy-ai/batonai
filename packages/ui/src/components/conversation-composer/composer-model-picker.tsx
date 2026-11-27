import { memo, useState } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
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
  const t = useTranslator(uiMessages);
  const [open, setOpen] = useState(false);
  const { providers, value } = selection;
  const provider = providers.find(({ id }) => id === value.providerId);
  const model = provider?.models.find(({ id }) => id === value.modelId);
  const effort =
    model?.efforts?.find((level) => level.value === value.effort) ??
    model?.efforts?.find((level) => level.value === model.defaultEffort) ??
    model?.efforts?.[0];
  const modelLabel = model ? (model.shortLabel ?? model.label) : t('composerSelectModel');
  const label = effort ? `${modelLabel} ${effort.label}` : modelLabel;
  const trigger = (
    <Button
      aria-label={t('composerModelAndEffortValue', { label })}
      size="sm"
      variant="pill"
      disabled={disabled}
    >
      {provider?.icon && (
        <span aria-hidden="true" className="flex size-3.5 shrink-0 items-center justify-center">
          {provider.icon}
        </span>
      )}
      <span className="-translate-y-px truncate text-[12.5px] font-medium text-foreground">
        {modelLabel}
      </span>
      {effort && (
        <>
          {' '}
          <span className="-ms-0.5 -translate-y-px shrink-0 text-caption font-normal text-muted-foreground">
            {effort.label}
          </span>
        </>
      )}
    </Button>
  );

  return (
    <div className="min-w-0 max-w-full [&>button]:h-6.5 [&>button]:max-w-full [&>button]:gap-0.75 [&>button]:px-2.5 [&_svg]:size-3.5">
      {disabled ? (
        trigger
      ) : (
        <Popover
          label={t('composerModelAndEffort')}
          align="start"
          side="top"
          padding="none"
          open={open}
          onOpenChange={setOpen}
          trigger={trigger}
        >
          <ComposerModelPanel
            selection={selection}
            model={model}
            effort={effort?.value}
            open={open}
          />
        </Popover>
      )}
    </div>
  );
});
