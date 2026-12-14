// Entries match one rule and a repository-relative path or JSX element. A value narrows the match.
export const uiExceptions = [
  {
    rule: 'UI-COLOR-01',
    file: 'frontend/packages/ui/src/tokens.css',
    reason: 'The theme token source defines the palette consumed by semantic color utilities.',
  },
  {
    rule: 'UI-RADIUS-01',
    file: 'frontend/packages/ui/src/tokens.css',
    reason: 'The theme token source defines the named radius tiers.',
  },
  {
    rule: 'UI-ARBITRARY-01',
    file: 'frontend/packages/features/daemon-status/src/views/daemon-status-details.tsx',
    value: 'grid-cols-[auto_minmax(0,1fr)]',
    reason:
      'The daemon status definition list aligns all labels to the widest label and wraps long values.',
  },
  {
    rule: 'UI-TITLE-01',
    element: 'iframe',
    reason: 'An iframe title provides an accessible name for the embedded document.',
  },
];
