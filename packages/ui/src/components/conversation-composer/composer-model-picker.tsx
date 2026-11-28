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
      data-slot="composer-model-trigger"
      aria-label={t('composerModelAndEffortValue', { label })}
      size="sm"
      variant="pill"
      disabled={disabled}
    >
      {provider?.icon && (
        <span aria-hidden="true" className="flex size-4 shrink-0 items-center justify-center">
          {provider.icon}
        </span>
      )}
      <span className="translate-y-px truncate text-stream-title font-medium text-foreground">
        {modelLabel}
      </span>
      {effort && (
        <>
          {' '}
          <span className="ml-auto mr-[5.3px] shrink-0 text-label font-normal text-muted-foreground">
            {effort.label}
          </span>
        </>
      )}
    </Button>
  );

  return (
    <div className="min-w-0 max-w-full [&>button]:h-7.5 [&>button]:w-52 [&>button]:max-w-full [&>button]:gap-1.5 [&>button]:rounded-lg [&>button]:px-2.25 [&_svg]:size-4">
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
