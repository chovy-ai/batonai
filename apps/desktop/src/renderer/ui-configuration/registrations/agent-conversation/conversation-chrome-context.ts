import { createContext, useContext } from 'react';

export interface OpenNewConversationPickerOptions {
  readonly mode?: 'navigate' | 'new-tab';
  readonly currentCwd?: string;
}

export interface ConversationChromeValue {
  readonly sidebarOpen: boolean;
  readonly toggleSidebar: () => void;
  readonly sidebarWidth: number;
  readonly setSidebarWidth: (width: number) => void;
  readonly projectFilter: string | undefined;
  readonly setProjectFilter: (projectId: string | undefined) => void;
  readonly openNewConversationPicker: (options?: OpenNewConversationPickerOptions) => void;
}

export const ConversationChromeContext = createContext<ConversationChromeValue | null>(null);

export function useConversationChrome(): ConversationChromeValue | null {
  return useContext(ConversationChromeContext);
}
