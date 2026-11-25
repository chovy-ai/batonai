import { type MouseEvent, memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Button } from '../button/button';
import { Tooltip } from '../tooltip/tooltip';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import type { ComposerModelProvider } from './conversation-composer-types';

export const ComposerModelProviderRail = memo(function ComposerModelProviderRail({
  providers,
  activeProviderId,
  onSelectProvider,
}: {
  providers: readonly ComposerModelProvider[];
  activeProviderId?: string;
  onSelectProvider: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  const t = useTranslator(uiMessages);

  return (
    <fieldset className="baton-scrollbar max-h-72 min-w-0 overflow-auto border-b border-divider p-1 @md:border-r @md:border-b-0">
      <legend className="sr-only">{t('composerModelProvider')}</legend>
      <div className="flex gap-1 @md:flex-col">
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
                  <span aria-hidden="true" className="flex">
                    {icon}
                  </span>
                ) : (
                  label
                )}
              </Button>
            </Tooltip>
          ))}
        </TooltipProvider>
      </div>
    </fieldset>
  );
});
