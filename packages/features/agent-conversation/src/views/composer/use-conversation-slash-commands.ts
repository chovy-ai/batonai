import { usePersistCallback, useTranslator } from '@batonai/ui';
import type { ComposerSlashCommand } from '@batonai/ui/components';
import { BookOpen, Layers, X } from '@batonai/ui/icons';
import { createElement, useMemo } from 'react';
import type { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { useConversationCapabilities } from '../conversation-capabilities-context';
import { conversationMessages } from '../i18n';

export function useConversationSlashCommands(
  service: IAgentConversationService,
  id: string,
): {
  readonly commands: readonly ComposerSlashCommand[];
  readonly onCommandSelect: (command: ComposerSlashCommand) => void;
} {
  const t = useTranslator(conversationMessages);
  const capabilities = useConversationCapabilities();
  const draft = service.draft(id);
  const conversation = service.conversation(id);
  const summary = service.list.summaries.get(id) ?? conversation?.summary;
  const text = draft?.firstText ?? service.composer(id).text;

  const compactDisabled = Boolean(
    draft ||
      !service.session(id)?.turnIds.length ||
      summary?.archived ||
      summary?.status === 'running',
  );
  const clearDisabled = !text.trim();
  const skills = capabilities.skills;

  const commands = useMemo<readonly ComposerSlashCommand[]>(() => {
    const builtin: ComposerSlashCommand[] = [
      {
        id: 'builtin:compact',
        name: 'compact',
        category: 'builtin',
        description: t('slashCompactDesc'),
        icon: createElement(Layers, { size: 14, 'aria-hidden': true }),
        disabled: compactDisabled,
      },
      {
        id: 'builtin:clear',
        name: 'clear',
        category: 'builtin',
        description: t('slashClearDesc'),
        icon: createElement(X, { size: 14, 'aria-hidden': true }),
        disabled: clearDisabled,
      },
    ];
    const skillCommands: ComposerSlashCommand[] = (skills ?? []).map((skill) => ({
      id: `skill:${skill.id}`,
      name: skill.name,
      category: 'skill',
      description: skill.description,
      icon: createElement(BookOpen, { size: 14, 'aria-hidden': true }),
    }));
    return [...skillCommands, ...builtin];
  }, [clearDisabled, compactDisabled, skills, t]);

  const onCommandSelect = usePersistCallback((command: ComposerSlashCommand) => {
    if (command.id === 'builtin:compact') {
      void service.compact(id);
      return;
    }
    if (command.id === 'builtin:clear') {
      service.setText(id, '');
      return;
    }
    const current = (service.draft(id)?.firstText ?? service.composer(id).text).trimEnd();
    const next = current ? `${current} /${command.name} ` : `/${command.name} `;
    service.setText(id, next);
  });

  return { commands, onCommandSelect };
}
