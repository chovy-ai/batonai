export const artifacts = ['desktop.dmg', 'desktop.zip', 'checksums.txt'];

export const compactBreakpoint = 768;
export const initialListWidth = 38;
export const minListWidth = 26;
export const maxListWidth = 65;

export const runs = [
  { name: '桌面应用构建', branch: 'main', duration: '1 分 42 秒' },
  { name: '渲染进程检查', branch: 'codex/renderer', duration: '48 秒' },
  { name: '接口类型检查', branch: 'codex/proto', duration: '19 秒' },
  { name: '本地服务构建', branch: 'codex/daemon', duration: '37 秒' },
  { name: '模块边界检查', branch: 'main', duration: '12 秒' },
  { name: '桌面应用打包', branch: 'main', duration: '2 分 10 秒' },
  { name: '产物校验', branch: 'release', duration: '25 秒' },
  { name: '冒烟检查', branch: 'release', duration: '1 分 06 秒' },
] as const;

export type DesktopRun = (typeof runs)[number];
