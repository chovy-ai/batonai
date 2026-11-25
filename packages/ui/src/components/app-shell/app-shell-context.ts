import { createContext, useContext } from 'react';

export type TitleBarInset = 'none' | 'mac';

export interface AppShellContextValue {
  /** Width of the whole shell, used by layouts that follow the window's breakpoints. */
  readonly shellWidth: number;
  /** Shell narrower than 768px: page headers drop inline filters. */
  readonly isCompact: boolean;
  /** Whether the top bar leaves space for macOS traffic lights. */
  readonly titleBarInset: TitleBarInset;
}

export const AppShellContext = createContext<AppShellContextValue | null>(null);

export function useAppShellContext(): AppShellContextValue | null {
  return useContext(AppShellContext);
}
