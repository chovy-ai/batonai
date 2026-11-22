export const providerLabels = {
  claude: 'Claude Code',
  codex: 'Codex',
};

export function conversationTitle(title: string | undefined): string {
  return title?.trim() || '未命名对话';
}
