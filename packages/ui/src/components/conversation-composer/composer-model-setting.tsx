import { memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ComposerModelPicker } from './composer-model-picker';
import { ComposerSetting } from './composer-setting';
import type { ConversationComposerProps } from './conversation-composer-types';

export const ComposerModelSetting = memo(function ComposerModelSetting({
  selection,
  readOnly,
}: {
  selection?: ConversationComposerProps['model'];
  readOnly: boolean;
}) {
  const t = useTranslator(uiMessages);
  if (selection && 'providers' in selection) {
    return <ComposerModelPicker selection={selection} disabled={readOnly || selection.disabled} />;
  }
  return (
    <ComposerSetting
      label={t('composerModelAndEffort')}
      selection={selection}
      readOnly={readOnly}
      optionIcon="leading"
      compact
    />
  );
});
