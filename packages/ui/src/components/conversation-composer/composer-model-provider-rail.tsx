import { type MouseEvent, memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Lock } from '../../icons';
import { Button } from '../button/button';
import { Tooltip } from '../tooltip/tooltip';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import type { ComposerModelProvider } from './conversation-composer-types';

export const ComposerModelProviderRail = memo(function ComposerModelProviderRail({
  providers,
  activeProviderId,
  locked = false,
  onSelectProvider,
}: {
  providers: readonly ComposerModelProvider[];
  activeProviderId?: string;
  locked?: boolean;
  onSelectProvider: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  const t = useTranslator(uiMessages);

  return (
    <fieldset className="baton-scrollbar relative max-h-72 min-w-0 overflow-auto p-1.25 after:absolute after:inset-x-0 after:bottom-0 after:h-px after:ring-shadow-divider @md:after:inset-y-0 @md:after:left-auto @md:after:h-auto @md:after:w-px">
      <legend className="sr-only">{t('composerModelProvider')}</legend>
      <div className="flex items-center gap-0.5 @md:flex-col [&_button]:size-7.5">
        <TooltipProvider>
          {providers.map(({ id, label, icon }) => (
            <Tooltip key={id} content={label} side="right">
              <Button
                aria-label={label}
                aria-pressed={activeProviderId === id}
                size={icon ? 'icon-sm' : 'xs'}
                variant={activeProviderId === id ? 'selected' : 'ghost'}
                data-provider-id={id}
                onClick={onSelectProvider}
              >
                {icon ? (
                  <span
                    aria-hidden="true"
                    className={
                      activeProviderId === id
                        ? 'flex opacity-100'
                        : 'flex opacity-72 motion-safe:transition-opacity hover:opacity-100'
                    }
                  >
                    {icon}
                  </span>
                ) : (
                  label
                )}
              </Button>
            </Tooltip>
          ))}
          {locked && providers.length === 1 && (
            <Tooltip content={t('composerProviderLockedHint')} side="right">
              <span
                role="img"
                aria-label={t('composerProviderLockedHint')}
                data-slot="composer-provider-locked"
                className="inline-flex size-5.5 shrink-0 items-center justify-center rounded-md border border-dashed border-divider text-muted-foreground"
              >
                <Lock size={12} aria-hidden="true" />
              </span>
            </Tooltip>
          )}
        </TooltipProvider>
      </div>
    </fieldset>
  );
});
