export const inspectorFiles = [
  {
    path: 'header',
    name: 'conversation-detail-header.tsx',
    kind: 'update' as const,
    additions: 14,
    deletions: 22,
  },
  {
    path: 'side',
    name: 'conversation-side-panel.tsx',
    kind: 'update' as const,
    additions: 19,
    deletions: 11,
  },
];
export const inspectorPatch = [
  '@@ -74,14 +74,8 @@ ConversationDetailHeader',
  '-{summary?.cwd && <PathText value={cwd} />}',
  '-<Button aria-label="Choose folder" />',
  '+<ChangesToggle hasUnread={hasDiff} />',
  '+<ConversationHeaderMenu onFork={...} />',
  ' <Button aria-label="Close resources">',
  '   <PanelRight aria-hidden />',
  ' </Button>',
].join('\n');
