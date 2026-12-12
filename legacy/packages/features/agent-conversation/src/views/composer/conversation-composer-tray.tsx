import { observer } from 'mobx-react-lite';
import { ConversationDirectoryPicker } from './conversation-directory-picker';

interface ConversationComposerTrayProps {
  readonly id: string;
  readonly disabled?: boolean;
}

/** Outer tray context strip above the composer inner card (workspace directory + reserved Git branch slot). */
export const ConversationComposerTray = observer(function ConversationComposerTray({
  id,
  disabled = false,
}: ConversationComposerTrayProps) {
  return (
    <div
      data-slot="conversation-composer-tray"
      className="flex min-w-0 items-center justify-between gap-2"
    >
      <ConversationDirectoryPicker id={id} disabled={disabled} />
    </div>
  );
});
