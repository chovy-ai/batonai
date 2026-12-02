import { usePersistCallback } from '@batonai/ui';
import { useState } from 'react';
import type { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';

export function useConversationListExpansion(service: IAgentConversationService) {
  const [query, setQuery] = useState('');
  const [searchWorkingOpen, setSearchWorkingOpen] = useState(true);
  const searching = query.trim().length > 0;
  const changeQuery = usePersistCallback((value: string) => {
    setQuery(value);
    setSearchWorkingOpen(true);
  });
  const setWorkingOpen = usePersistCallback((open: boolean) => {
    if (searching) {
      setSearchWorkingOpen(open);
    } else {
      service.setSectionExpanded('working', open);
    }
  });
  const setArchivedOpen = usePersistCallback((open: boolean) =>
    service.setSectionExpanded('archived', open),
  );
  const { sectionExpansion } = service.list;
  return {
    query,
    changeQuery,
    searching,
    workingOpen: searching ? searchWorkingOpen : (sectionExpansion.working ?? true),
    archivedOpen: sectionExpansion.archived === true,
    setWorkingOpen,
    setArchivedOpen,
  };
}
