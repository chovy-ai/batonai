import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Button } from '../button/button';
import { SelectionBar } from '../selection-bar/selection-bar';

export const ConversationListSelection = memo(function ConversationListSelection({
  count,
  active,
  archived,
  onClear,
  onChangeArchive,
}: {
  readonly count: number;
  readonly active: boolean;
  readonly archived: boolean;
  readonly onClear: () => void;
  readonly onChangeArchive: (archived: boolean) => void;
}) {
  const t = useTranslator(uiMessages);
  const archive = usePersistCallback(() => onChangeArchive(true));
  const restore = usePersistCallback(() => onChangeArchive(false));
  return (
    <SelectionBar
      count={count}
      onClear={onClear}
      actions={
        <>
          {active && (
            <Button size="sm" onClick={archive}>
              {t('conversationArchiveSelection')}
            </Button>
          )}
          {archived && (
            <Button size="sm" onClick={restore}>
              {t('conversationRestoreSelection')}
            </Button>
          )}
        </>
      }
    />
  );
});
