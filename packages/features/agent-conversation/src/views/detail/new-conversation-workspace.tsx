import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { ConversationWelcomeTray, Select } from '@batonai/ui/components';
import { Folder } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { newConversationTips } from './new-conversation-prompts';

const browse = 'browse-directory';

export const NewConversationWorkspace = observer(function NewConversationWorkspace({
  draftKey,
}: {
  readonly draftKey: string;
}) {
  const service = useService(IAgentConversationService);
  const draft = service.draft(draftKey);
  const cwd = draft?.cwd;
  const projects = service.list.projects;
  const select = usePersistCallback((path: string) => {
    if (path === browse) {
      void service.chooseDirectory(draftKey);
      return;
    }
    service.setDraftDirectory(draftKey, path);
  });
  const options = useMemo(() => {
    const entries = projects.map(({ path, title }) => ({ value: path, label: title }));
    if (cwd && !entries.some(({ value }) => value === cwd)) {
      entries.unshift({
        value: cwd,
        label:
          cwd
            .split(/[/\\]+/)
            .filter(Boolean)
            .at(-1) ?? cwd,
      });
    }
    return [...entries, { value: browse, label: '使用已有项目' }];
  }, [cwd, projects]);
  if (!draft) {
    return null;
  }
  return (
    <ConversationWelcomeTray
      directory={
        <Select
          aria-label="工作目录"
          appearance="directory"
          placeholder="选择工作目录"
          leadingIcon={<Folder size={15} aria-hidden="true" className="shrink-0" />}
          options={options}
          value={cwd ?? ''}
          onValueChange={select}
          disabled={draft.creating || draft.uncertain || Boolean(draft.conversationId)}
        />
      }
      tips={newConversationTips}
    />
  );
});
