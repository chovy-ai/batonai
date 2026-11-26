import { memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Kbd } from '../kbd/kbd';

const categoryKeys = ['Tab'] as const;
const optionKeys = ['ArrowUp', 'ArrowDown'] as const;

export const ComposerMenuHintBar = memo(function ComposerMenuHintBar({
  confirmLabel,
}: {
  readonly confirmLabel: string;
}) {
  const t = useTranslator(uiMessages);
  return (
    <div className="flex h-8 flex-wrap items-center gap-x-3.5 gap-y-1 border-t border-divider px-3 text-[10.5px] text-muted-foreground">
      <span className="flex items-center gap-1">
        <Kbd keys={categoryKeys} /> {t('composerHintSwitchCategory')}
      </span>
      <span className="flex items-center gap-1">
        <Kbd keys={optionKeys} /> {t('composerHintSwitchItem')}
      </span>
      <span className="flex items-center gap-1">
        <Kbd>↵</Kbd> {confirmLabel}
      </span>
    </div>
  );
});
