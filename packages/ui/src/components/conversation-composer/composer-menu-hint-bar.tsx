import { memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Kbd } from '../kbd/kbd';

export const ComposerMenuHintBar = memo(function ComposerMenuHintBar({
  confirmLabel,
}: {
  readonly confirmLabel: string;
}) {
  const t = useTranslator(uiMessages);
  return (
    <div className="relative flex h-8 flex-wrap items-center gap-y-1 px-3 text-[10.5px] text-muted-foreground before:absolute before:inset-x-0 before:top-0 before:h-px before:ring-shadow-divider">
      <span className="flex w-26 items-center gap-1.25">
        <Kbd size="hint">Tab</Kbd>{' '}
        <span className="-translate-y-[0.5px]">{t('composerHintSwitchCategory')}</span>
      </span>
      <span className="flex w-22.5 items-center gap-1.25">
        <Kbd size="hint">↑ ↓</Kbd>{' '}
        <span className="-translate-y-[0.5px]">{t('composerHintSwitchItem')}</span>
      </span>
      <span className="flex items-center gap-1.25">
        <Kbd size="hint">↵</Kbd> <span className="-translate-y-[0.5px]">{confirmLabel}</span>
      </span>
    </div>
  );
});
