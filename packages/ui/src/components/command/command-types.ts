import type { ReactNode } from 'react';
import type { ShortcutKey } from '../../lib/shortcut';

export interface CommandOption {
  value: string;
  label: string;
  /** Optional muted inline hint rendered beside the primary label (e.g., resolved default model name). */
  inlineHint?: string;
  description?: string;
  icon?: ReactNode;
  trailing?: ReactNode;
  /** Optional muted trailing monospace metadata (e.g., repository or folder name). */
  meta?: string;
  keywords?: string[];
  shortcut?: string | readonly ShortcutKey[];
  group?: string;
  disabled?: boolean;
}

export interface CommandProps {
  options: readonly CommandOption[];
  onSelect: (value: string) => void;
  label: string;
  placeholder?: string;
  /** Optional trailing keyboard hint in the search field. */
  searchHint?: ReactNode;
  emptyText?: string;
  /** Optional rich empty state rendered inside the list when no options match. */
  emptyContent?: ReactNode;
  selectedValue?: string;
  selectedValues?: readonly string[];
  selectionIndicatorPosition?: 'start' | 'end' | 'inline';
  autoFocus?: boolean;
  /** Controlled search query for async or external filtering. */
  searchValue?: string;
  /** Called whenever the search input changes. */
  onSearchChange?: (value: string) => void;
  /** Enables local cmdk filtering; defaults to false when onSearchChange is provided. */
  shouldFilter?: boolean;
  /** Shows a loading indicator while async results are being fetched. */
  loading?: boolean;
  /** Status label displayed while loading with no options. */
  loadingText?: string;
  /** Optional back action shown in place of the leading search icon and triggered by Backspace on an empty input. */
  onBack?: () => void;
  /** Accessible label for the back button. */
  backLabel?: string;
  /** Optional sticky footer bar rendered below the scrollable list. */
  listFooter?: ReactNode;
  /** Visual style for per-row shortcut hints. Default 'kbd'. */
  shortcutVariant?: 'kbd' | 'plain' | 'palette';
  /** Vertical alignment for row icons when rows include descriptions. Default 'center'. */
  iconAlign?: 'center' | 'start';
  /** Row and search bar density. Compact matches inline popover menus such as the model picker. */
  density?: 'default' | 'compact';
}
