import { createContext, useContext } from 'react';

export interface ConversationSkillItem {
  readonly id: string;
  readonly name: string;
  readonly description?: string;
}

export interface ConversationCapabilities {
  readonly skills?: readonly ConversationSkillItem[];
  readonly onOpenInEditor?: (path: string) => void;
  /** Unified switch controlling secondary side-conversation entry points (OD-1). */
  readonly sideConversationEntries?: boolean;
}

const defaultCapabilities: ConversationCapabilities = {};

export const ConversationCapabilitiesContext =
  createContext<ConversationCapabilities>(defaultCapabilities);

export function useConversationCapabilities(): ConversationCapabilities {
  return useContext(ConversationCapabilitiesContext);
}
