import type { ComposerReferenceCategory } from '@batonai/ui/components';
import { Bot, ClipboardList, MessageSquare, User } from '@batonai/ui/icons';

export const composerReferenceExamples = {
  categories: [
    {
      value: 'conversations',
      label: '会话',
      options: [
        '构建日志',
        '桌面端发布检查',
        '登录流程回归',
        '工作区导航调整',
        '消息输入框设计',
        '测试报告整理',
        '主题样式检查',
      ].map((label) => ({
        value: label,
        label,
        group: '我的会话',
        icon: <MessageSquare />,
      })),
    },
    {
      value: 'tasks',
      label: '任务',
      options: [
        { value: 'BAT-12', label: '修复启动提示', group: '工作区任务', icon: <ClipboardList /> },
        { value: 'BAT-18', label: '整理发布说明', group: '工作区任务', icon: <ClipboardList /> },
      ],
    },
    {
      value: 'agents',
      label: '智能体',
      options: [
        { value: 'reviewer', label: '代码审查', group: '工作区智能体', icon: <Bot /> },
        { value: 'assistant', label: '开发助手', group: '工作区智能体', icon: <Bot /> },
      ],
    },
    {
      value: 'members',
      label: '成员',
      options: [
        { value: 'lin', label: '陈琳', group: '工作区成员', icon: <User /> },
        { value: 'yu', label: '周宇', group: '工作区成员', icon: <User /> },
      ],
    },
  ] satisfies readonly ComposerReferenceCategory[],
};
