import { Bot, LockOpen, ShieldCheck } from '@batonai/ui/icons';

export const composerPermissionExamples = [
  { value: 'default', label: '请求批准', icon: <ShieldCheck /> },
  { value: 'auto', label: '帮我批准', icon: <Bot /> },
  {
    value: 'full_access',
    label: '完全访问权限',
    selectedLabel: '完全访问',
    icon: <LockOpen />,
  },
];
