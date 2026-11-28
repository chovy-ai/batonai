import { RadioGroup as Primitive } from 'radix-ui';
import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Lightning } from '../../icons';
import { cn } from '../../lib/cn';
import { ComposerPermissionPicker } from './composer-permission-picker';
import type { ComposerSelection } from './conversation-composer-types';

export const ComposerModelFooter = memo(function ComposerModelFooter({
  serviceTier,
  permissionMode,
  disabled,
}: {
  serviceTier?: ComposerSelection;
  permissionMode?: ComposerSelection;
  disabled?: boolean;
}) {
  const t = useTranslator(uiMessages);
  const selectServiceTier = usePersistCallback((tier: string) => {
    if (serviceTier && tier !== serviceTier.value) {
      serviceTier.onValueChange(tier);
    }
  });

  if (!serviceTier && !permissionMode) {
    return null;
  }

  return (
    <footer
      data-slot="composer-model-footer"
      className="flex h-10.5 flex-wrap items-center justify-between gap-2 ring-shadow-divider px-2.5 py-1 [&_[data-slot=composer-permission-trigger]]:w-27.5 [&_[data-slot=composer-permission-trigger]]:justify-start [&_[data-slot=composer-permission-trigger]]:gap-1.5 [&_[data-slot=composer-permission-trigger]]:ps-2.5 [&_[data-slot=composer-permission-trigger]]:pe-1.25 [&_[data-slot=composer-permission-trigger]>svg:last-child]:size-3.25 [&_[data-slot=composer-permission-trigger]>svg:last-child]:text-muted-foreground [&_[data-slot=composer-permission-trigger]>svg:last-child]:ml-auto"
    >
      {serviceTier ? (
        <Primitive.Root
          aria-label={t('composerServiceTier')}
          value={serviceTier.value}
          onValueChange={selectServiceTier}
          disabled={serviceTier.disabled}
          className="inline-flex w-37.5 items-center rounded-(--baton-radius-stream-control) bg-secondary p-0.5 ring-shadow-divider forced-colors:border forced-colors:border-divider"
        >
          {serviceTier.options.map((tier) => {
            const selected = tier.value === serviceTier.value;
            const icon =
              tier.icon ??
              (tier.value === 'fast' ? (
                <Lightning size={13} aria-hidden="true" className="shrink-0 opacity-80" />
              ) : null);
            return (
              <Primitive.Item
                key={tier.value}
                value={tier.value}
                disabled={serviceTier.disabled || tier.disabled}
                className={cn(
                  'inline-flex h-6 min-w-0 flex-1 items-center gap-1 rounded-sm px-1.75 text-stream-action first:w-19 first:flex-none first:justify-center first:px-1 font-normal motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50',
                  selected
                    ? 'bg-tray-pill-active font-medium text-foreground shadow-control'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {icon}
                <span className="translate-y-[0.5px]">{tier.selectedLabel ?? tier.label}</span>
              </Primitive.Item>
            );
          })}
        </Primitive.Root>
      ) : (
        <span />
      )}
      {permissionMode && (
        <ComposerPermissionPicker
          selection={permissionMode}
          readOnly={Boolean(disabled)}
          align="end"
          side="top"
        />
      )}
    </footer>
  );
});
