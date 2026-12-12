import { defineMessages } from '@batonai/ui';

export const daemonStatusMessages = defineMessages('daemonStatus', {
  'zh-CN': {
    panelTitle: '本地服务',
    connected: '已连接',
    failed: '连接失败',
    reconnecting: '正在重新连接…',
    connecting: '连接中…',
    connectFailed: '无法连接本地服务：{message}',
    copyDiagnostic: '复制诊断信息',
    copyFailed: '复制失败，请重试',
    version: '版本',
    pid: '进程号',
    startedAt: '启动时间',
  },
  'en-US': {
    panelTitle: 'Local Service',
    connected: 'Connected',
    failed: 'Disconnected',
    reconnecting: 'Reconnecting…',
    connecting: 'Connecting…',
    connectFailed: 'Unable to connect to local service: {message}',
    copyDiagnostic: 'Copy diagnostics',
    copyFailed: 'Copy failed. Please try again.',
    version: 'Version',
    pid: 'PID',
    startedAt: 'Started at',
  },
});
