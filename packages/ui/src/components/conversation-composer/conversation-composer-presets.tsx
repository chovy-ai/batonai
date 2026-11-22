import { Bot, ClaudeLogo, LockOpen, OpenAIBlossom, ShieldCheck } from '../../icons';

export const conversationPermissionOptions = [
  { value: 'default', label: '请求批准', icon: <ShieldCheck /> },
  { value: 'auto', label: '帮我批准', icon: <Bot /> },
  {
    value: 'full_access',
    label: '完全访问权限',
    selectedLabel: '完全访问',
    icon: <LockOpen />,
  },
] as const;

export const conversationProviderIcons = {
  claude: <ClaudeLogo size={16} aria-hidden="true" />,
  codex: (
    <span className="flex size-4 shrink-0 items-center justify-center overflow-hidden">
      <OpenAIBlossom size={32} aria-hidden="true" />
    </span>
  ),
};
