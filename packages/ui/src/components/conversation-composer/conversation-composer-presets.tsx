import { Bot, ClaudeLogo, LockOpen, OpenAIBlossom, ShieldCheck } from '../../icons';

export const conversationPermissionOptions = [
  {
    value: 'default',
    label: '默认权限',
    description: '写入文件与终端命令前请求确认',
    icon: <ShieldCheck />,
  },
  {
    value: 'auto',
    label: '自动编辑',
    description: '自动放行文件修改，命令仍需确认',
    icon: <Bot />,
  },
  {
    value: 'full_access',
    label: '完全自动',
    selectedLabel: '完全自动',
    description: '连续执行读写与终端命令',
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
