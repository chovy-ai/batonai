export const providerLabels = {
  claude: 'Claude Code',
  codex: 'Codex',
};

/** Display name of a provider; unknown providers such as dev fixtures show their ID. */
export function providerName(provider: string): string {
  return provider === 'claude' || provider === 'codex' ? providerLabels[provider] : provider;
}

export function conversationTitle(title: string | undefined): string {
  return title?.trim() || '未命名对话';
}
