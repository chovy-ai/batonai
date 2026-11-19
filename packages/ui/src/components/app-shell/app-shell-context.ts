import { createContext, useContext } from 'react';

export type TitleBarInset = 'none' | 'mac';

export interface AppShellContextValue {
  readonly shellWidth: number;
  readonly isCompact: boolean;
  readonly sidebarOpen: boolean;
  readonly sidebarVisible: boolean;
  readonly titleBarInset: TitleBarInset;
  readonly needsTrafficLightInset: boolean;
  readonly toggleSidebar: () => void;
  readonly closeSidebar: () => void;
}

export const AppShellContext = createContext<AppShellContextValue | null>(null);

export function useAppShellContext(): AppShellContextValue | null {
  return useContext(AppShellContext);
}
