import { memo } from 'react';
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
  if (selection && 'providers' in selection) {
    return <ComposerModelPicker selection={selection} disabled={readOnly || selection.disabled} />;
  }
  return (
    <ComposerSetting
      label="模型与推理强度"
      selection={selection}
      readOnly={readOnly}
      optionIcon="leading"
      compact
    />
  );
});
