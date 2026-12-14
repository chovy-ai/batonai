import { createContext, type RefObject } from 'react';

export const ComboboxContext = createContext<{
  chipsRef: RefObject<Element | null> | null;
  multiple: boolean;
}>({
  chipsRef: null,
  multiple: false,
});
