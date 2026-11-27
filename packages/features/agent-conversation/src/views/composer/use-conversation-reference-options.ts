import { useTranslator } from '@batonai/ui';
import type { CommandOption, ComposerReferenceCategory } from '@batonai/ui/components';
import { FileCode, MessageSquare } from '@batonai/ui/icons';
import { createElement, useMemo } from 'react';
import type {
  IConversationListModel,
  IConversationWorkspaceModel,
} from '../../agent-conversation/agent-conversation.interface';
import { useConversationCapabilities } from '../conversation-capabilities-context';
import { compactWorkdir, conversationTitle } from '../conversation-presentation';
import { conversationMessages } from '../i18n';

export function useConversationReferenceOptions(
  currentId: string,
  list: IConversationListModel,
  workspace?: IConversationWorkspaceModel,
) {
  const t = useTranslator(conversationMessages);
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
            icon: createElement(FileCode),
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
        monospace: true,
        label: t('refCategoryFiles'),
        options: fileOptions,
      },
      {
        value: 'conversations',
        label: t('refCategoryConversations'),
        options: groups
          .filter(({ conversationId }) => conversationId !== currentId)
          .map(({ conversationId, title, cwd }) => ({
            value: conversationId,
            icon: createElement(MessageSquare),
            label: conversationTitle(title).replace(/\s+/g, ' '),
            description: compactWorkdir(cwd) || undefined,
            group: compactWorkdir(cwd) || undefined,
          })),
      },
      {
        value: 'skills',
        label: t('refCategorySkills'),
        options: (skills ?? []).map((skill) => ({
          value: `skill:${skill.id}`,
          label: skill.name,
          description: skill.description,
        })),
      },
    ];
    const files = categories[0];
    const recent = categories[1];
    if (files && recent) {
      files.relatedOptions = recent.options
        .slice(0, 1)
        .map((option) => ({ ...option, group: t('refCategoryConversations') }));
    }
    return { categories };
  }, [currentId, fileOptions, groups, skills, t]);
}
