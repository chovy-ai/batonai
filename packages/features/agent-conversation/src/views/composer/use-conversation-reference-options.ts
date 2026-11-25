import type { CommandOption, ComposerReferenceCategory } from '@batonai/ui/components';
import { useMemo } from 'react';
import type {
  IConversationListModel,
  IConversationWorkspaceModel,
} from '../../agent-conversation/agent-conversation.interface';
import { useConversationCapabilities } from '../conversation-capabilities-context';
import { compactWorkdir, conversationTitle } from '../conversation-presentation';

export function useConversationReferenceOptions(
  currentId: string,
  list: IConversationListModel,
  workspace?: IConversationWorkspaceModel,
) {
  const capabilities = useConversationCapabilities();
  const groups = list.referenceConversations;
  const skills = capabilities.skills;
  const directories = workspace?.directories;

  const fileOptions = useMemo<readonly CommandOption[]>(() => {
    if (!directories) {
      return [];
    }
    const seen = new Set<string>();
    const items: CommandOption[] = [];
    for (const resource of directories.values()) {
      if (resource.status !== 'ready') {
        continue;
      }
      for (const entry of resource.value.entries) {
        if (entry.kind === 'file' && !seen.has(entry.path)) {
          seen.add(entry.path);
          items.push({
            value: `file:${entry.path}`,
            label: entry.name,
            description: compactWorkdir(entry.path) || undefined,
          });
        }
      }
    }
    return items;
  }, [directories, directories?.size]);

  return useMemo(() => {
    const categories: ComposerReferenceCategory[] = [
      {
        value: 'files',
        label: '文件',
        options: fileOptions,
      },
      {
        value: 'conversations',
        label: '本机会话',
        options: groups
          .filter(({ conversationId }) => conversationId !== currentId)
          .map(({ conversationId, title, cwd }) => ({
            value: conversationId,
            label: conversationTitle(title).replace(/\s+/g, ' '),
            description: compactWorkdir(cwd) || undefined,
            group: compactWorkdir(cwd) || undefined,
          })),
      },
      {
        value: 'skills',
        label: '技能',
        options: (skills ?? []).map((skill) => ({
          value: `skill:${skill.id}`,
          label: skill.name,
          description: skill.description,
        })),
      },
    ];
    return { categories };
  }, [currentId, fileOptions, groups, skills]);
}
