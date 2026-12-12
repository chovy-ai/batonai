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
    <div className="relative [&_kbd]:h-5 [&_kbd]:rounded-(--baton-radius-thumbnail) [&_kbd]:text-stream-chip [&_kbd]:px-1.5 [&_kbd]:w-[34.8px] [&>span:last-child_kbd]:w-5.5 flex h-9 flex-wrap items-center gap-y-1 px-3.5 text-caption text-muted-foreground before:absolute before:inset-x-0 before:top-0 before:h-px before:ring-shadow-divider">
      <span className="flex w-30 items-center gap-1.5">
        <Kbd size="hint">← →</Kbd>{' '}
        <span className="-translate-y-[1.5px]">{t('composerHintSwitchCategory')}</span>
      </span>
      <span className="flex w-27 items-center gap-1.5">
        <Kbd size="hint">↑ ↓</Kbd>{' '}
        <span className="-translate-y-[1.5px]">{t('composerHintSwitchItem')}</span>
      </span>
      <span className="flex items-center gap-1.5">
        <Kbd size="hint">↵</Kbd>
        <Kbd size="hint">Tab</Kbd>
        <span className="-translate-y-[1.5px]">{confirmLabel}</span>
      </span>
    </div>
  );
});
