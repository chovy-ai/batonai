import { type ChangeEvent, memo, type RefObject } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Plus } from '../../icons';
import { Button } from '../button/button';
import type { ComposerEditorHandle } from './composer-editor-types';
import { ComposerModelSetting } from './composer-model-setting';
import { ComposerPermissionPicker } from './composer-permission-picker';
import { ComposerReferenceMenu } from './composer-reference-menu';
import { ComposerSetting } from './composer-setting';
import { ComposerSlashMenu } from './composer-slash-menu';
import { ComposerUsage } from './composer-usage';
import type { ConversationComposerProps } from './conversation-composer-types';
import type { useComposerCommands } from './use-composer-commands';
import type { useComposerReferences } from './use-composer-references';

interface ComposerToolsBarProps {
  readOnly: boolean;
  editorRef: RefObject<ComposerEditorHandle | null>;
  surfaceRef: RefObject<HTMLDivElement | null>;
  pickerRef: RefObject<HTMLInputElement | null>;
  canAddFiles: boolean;
  hasFilesAction: boolean;
  openPicker: () => void;
  handleFileSelection: (event: ChangeEvent<HTMLInputElement>) => void;
  hasCommands: boolean;
  commandPicker: ReturnType<typeof useComposerCommands>;
  hasReferences: boolean;
  referencePicker: ReturnType<typeof useComposerReferences>;
  model: ConversationComposerProps['model'];
  serviceTier: ConversationComposerProps['serviceTier'];
  agent: ConversationComposerProps['agent'];
  usage: ConversationComposerProps['usage'];
  permission: ConversationComposerProps['permission'];
}

export const ComposerToolsBar = memo(function ComposerToolsBar({
  readOnly,
  editorRef,
  surfaceRef,
  pickerRef,
  canAddFiles,
  hasFilesAction,
  openPicker,
  handleFileSelection,
  hasCommands,
  commandPicker,
  hasReferences,
  referencePicker,
  model,
  serviceTier,
  agent,
  usage,
  permission,
}: ComposerToolsBarProps) {
  const t = useTranslator(uiMessages);
  const hasLeadingTools = Boolean(hasFilesAction || hasReferences || model || serviceTier || agent);
  const hasTrailingTools = Boolean(usage || permission);

  return (
    <div className="flex min-w-0 items-center gap-1">
      {hasCommands && (
        <ComposerSlashMenu
          open={commandPicker.open}
          category={commandPicker.category}
          items={commandPicker.items}
          hasMore={commandPicker.hasMore}
          showMore={commandPicker.showMore}
          listId={commandPicker.listId}
          activeOptionId={commandPicker.activeOptionId}
          onOpenChange={commandPicker.onOpenChange}
          selectCategory={commandPicker.selectCategory}
          selectCommand={commandPicker.selectCommand}
          editorRef={editorRef}
          anchorRef={surfaceRef}
        />
      )}
      {hasLeadingTools && (
        <div className="flex min-h-7.5 min-w-0 flex-1 items-center gap-1">
          {(hasFilesAction || hasReferences) && (
            <div className="flex shrink-0 items-center -space-x-0.5 [&>button]:size-7">
              {hasFilesAction && (
                <>
                  <input
                    ref={pickerRef}
                    type="file"
                    multiple
                    hidden
                    disabled={!canAddFiles}
                    onChange={handleFileSelection}
                  />
                  <Button
                    size="icon-sm"
                    variant="subtle"
                    aria-label={t('composerAddAttachment')}
                    onClick={openPicker}
                    disabled={!canAddFiles}
                  >
                    <Plus size={16} aria-hidden="true" className="size-4" />
                  </Button>
                </>
              )}
              {hasReferences && (
                <ComposerReferenceMenu
                  {...referencePicker}
                  editorRef={editorRef}
                  anchorRef={surfaceRef}
                />
              )}
            </div>
          )}
          <ComposerModelSetting selection={model} readOnly={readOnly} />
          <ComposerSetting
            label={t('composerServiceTier')}
            selection={serviceTier}
            readOnly={readOnly}
          />
          <ComposerSetting
            label={t('composerAgent')}
            selection={agent}
            readOnly={readOnly}
            optionIcon="only"
          />
        </div>
      )}
      {hasTrailingTools && (
        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          {usage && <ComposerUsage {...usage} />}
          <ComposerPermissionPicker selection={permission} readOnly={readOnly} />
        </div>
      )}
    </div>
  );
});
