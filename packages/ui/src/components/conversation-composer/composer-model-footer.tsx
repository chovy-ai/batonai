import { RadioGroup as Primitive } from 'radix-ui';
import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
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
      className="flex min-h-9.5 flex-wrap items-center justify-between gap-2 border-t border-divider px-2.5 py-1"
    >
      {serviceTier ? (
        <Primitive.Root
          aria-label={t('composerServiceTier')}
          value={serviceTier.value}
          onValueChange={selectServiceTier}
          disabled={serviceTier.disabled}
          className="inline-flex items-center rounded-md bg-secondary p-0.5"
        >
          {serviceTier.options.map((tier) => {
            const selected = tier.value === serviceTier.value;
            return (
              <Primitive.Item
                key={tier.value}
                value={tier.value}
                disabled={serviceTier.disabled || tier.disabled}
                className={cn(
                  'rounded-sm px-2 py-0.5 text-micro font-medium motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50',
                  selected
                    ? 'bg-tray-pill-active text-foreground shadow-control'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {tier.selectedLabel ?? tier.label}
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
