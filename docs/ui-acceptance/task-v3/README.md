# 任务看板 v3 验收记录

实现已覆盖 38 个模块、5 个整页场景及三档桌面尺寸；**严格逐像素 1:1 验收尚未通过**。本记录保留实际差异，不把 pixelmatch 的抗锯齿容差结果当作严格像素相等。

- 工作分支：`codex/main-20261128`；从远端 main `074a553d46de4aa0c7016bf2af58ee06ecdbf115` 切出。
- 视觉来源仅为 `modules.json` 所列 v3 源码/SVG、interaction-motion-v1 Section 04–05、desktop v26 和 `design.md`。原始设计未修改；SHA-256 见 `evidence/source-hashes.json`。
- 按用户回复移除任务正文、评论与样例中的表情反应，不保留空白占位。
- `preview.html` 使用生产 AppTopBar、PageContainer、TaskBoardRoute、UiConfigurationService、共享 AppShell 和 TaskBoardService；业务数据服务、daemon 连接状态和无关聊天页为固定样例。
- PR 与费用数据仅在 `component-preview.html` 用明确的设计样例验证；生产页面显示真实空状态。

## 拆分清单与执行顺序

先逐个实现/截图小模块，再组合五个整页，随后检查统一视觉规范与动效，最后重复静态截图。模块状态与证据索引见 `modules.json`。

| ID  | 小模块                         |
| --- | ------------------------------ |
| 1   | 壳层与标签                     |
| 2   | Tasks 头                       |
| 3   | Views                          |
| 4   | Pinned                         |
| 5   | 项目节点与 Hover               |
| 6   | 子树与连接线                   |
| 7   | 目录抽屉                       |
| 8   | 目录与 Worktree 卡             |
| 9   | 项目配置 Panel                 |
| 10  | 单行页头                       |
| 11  | View 菜单                      |
| 12  | Filter                         |
| 13  | 运行中胶囊                     |
| 14  | Display                        |
| 15  | 列头与隐藏列                   |
| 16  | 任务卡                         |
| 17  | 批量条及菜单                   |
| 18  | Peek 浮层与页头                |
| 19  | Peek 属性胶囊与 Popover        |
| 20  | Peek 正文与子任务              |
| 21  | Peek 活动与评论                |
| 22  | 详情页头与 Agent Chip          |
| 23  | 正文（表情反应按用户要求移除） |
| 24  | 子任务                         |
| 25  | 折叠活动                       |
| 26  | 评论悬停操作                   |
| 27  | 智能体回复流                   |
| 28  | 评论框与 Trigger Chips         |
| 29  | 刻度轨                         |
| 30  | 属性与 Add property            |
| 31  | Git Worktree                   |
| 32  | Pull Requests                  |
| 33  | Execution log                  |
| 34  | 手动创建                       |
| 35  | 智能体创建                     |
| 36  | 创建属性菜单                   |
| 37  | RunHint 与 DraftDot            |
| 38  | 创建底栏                       |

## 原生像素对比

真实 Chromium、DPR 1、固定 1440×900、Light/Dark。先等待字体与有限动画完成，再设置 reduced motion。原 SVG 以 2944×5320 原尺寸栅格化，固定裁剪：Light x=24，Dark x=1480；五行 y=164 + 964×index，各 1440×900。

`compare.py` 拒绝尺寸不等，不缩放、不搜索偏移、不做配准、不遮罩。每次生成严格 RGB 差异、SSIM、边缘差异、热力图、diff mask、差异框和 pixelmatch（threshold=0.1，includeAA=false）。

第一轮小模块：`evidence/small-modules-round-48.json`；第二轮整页：`evidence/assembled-scenes-round-48.json`。最新整页、32 个固定区域 × 2 主题、独立组件与双模创建均更新至第 109 轮。指标见 `evidence/final-modules.json`、`evidence/final-scenes.json` 与独立组件记录。第 112 轮 18 张静态截图与第 109 轮严格 RGB 相同。截图等待字体、两个绘制帧与有限动画完成，避免窗口尺寸更新后过早采样。

| 最后整页对比     | Light pixelmatch | Dark pixelmatch | Light 严格 RGB 差异 | Dark 严格 RGB 差异 |
| ---------------- | ---------------: | --------------: | ------------------: | -----------------: |
| 全局看板         |          0.5495% |         0.5704% |             6.1262% |            6.4079% |
| 看板 + Peek      |          2.5046% |         2.4765% |            25.0083% |           24.7476% |
| 全页详情         |          2.4228% |         2.4831% |            22.4793% |           22.2564% |
| 项目看板 + 目录  |          0.3847% |         0.4005% |             3.7019% |            4.6618% |
| 双模创建原始整页 |         19.8544% |         4.1299% |            80.2480% |           36.6836% |

正文区域、批量操作条、PR 面板、执行日志面板、费用柱图的 Light/Dark pixelmatch 均为 0；严格 RGB 对比仍存在边缘通道舍入差异，不能视为严格相等。Worktree 为 0.0159% / 0.0159%，目录卡为 0.7328% / 0.7127%，详情页头为 0.3844% / 0.3984%。Light 评论框为 0.4539%；单行页头 Light/Dark 为 0.0805% / 0.0925%。这些容差指标不代表严格 RGB 通过，逐通道残差仍完整保留。

第 85–98 轮按差异框修正了侧栏标题与徽章基线、PR 元信息宽度、14px 图标被按钮默认 16px 覆盖、Dark 运行状态强调色、Worktree 标签及按钮文字的 1px 偏差、目录卡胶囊与分段选择器、创建运行提示的位置。`FilterChip` 和创建属性清除按钮使用中性焦点 ring；真实 Chromium 的两主题焦点记录见 `evidence/focus-standards.json`。统一描边前后的 18 张静态截图完全相同，见 `evidence/standards-static-regression.json`。

为区分表情移除后的正常回流和组件本身偏差，`module-preview.html` 另外将真实子任务、评论、回复组件分别挂载在原稿声明的 `(340,208)`、`(340,412)`、`(340,506)` 位置；截图仍为原生 1440×900，没有图片配准、偏移搜索或缩放。`evidence/final-isolated-modules.json` 中子任务 Light/Dark 为 0.1494% / 0.1431%，回复流为 1.6350% / 1.5631%；评论完整区域从 3.7708% / 3.9575% 降至 0.3895% / 0.7312%，其中仍包括原稿反应条；公共内容区为 0.2589% / 0.7580%。该补充证据不替代上表原始整页指标。

第 101–104 轮修复了 Peek 胶囊累计约 2.75px 的横向偏移：采用源码外宽，并让末端留白吸收原生字宽差，中英文长名称仍可自然撑开。Peek 属性区域 Light/Dark 从 2.9139% / 2.6572% 降至 0.2529% / 0.2568%，见 `evidence/metadata-pills.json` 与最新模块指标。

回复流修正了任务密度下的 1.8px 图标笔画、摘要右端间距、文件标记基线、输出框 ring 与成功行颜色；整段 pixelmatch 没有因此降低，保留实际结果。原 SVG 将输出连续空格折叠，浏览器测得显示宽 303.4375px，原始终端文本宽 325.1074px（`evidence/svg-output-spacing.json`）；真实输出继续逐字保留。Read 样例的“2 files”没有对应数据，未写死。字体估算宽度、轮廓像素及透明度合成仍有残差。

同时修正了运行编号的数据来源：回复标题原先误用会话 `latestTurn.index`，与右侧执行历史可能不一致。两处现在读取详情 model 从完整倒序任务列表派生的 `taskRunNumbers`，新增纯内存测试覆盖新运行加入后旧编号稳定。当前真实 fixture 只有一次运行，因此两处均显示 `Run #1`；原稿样例为 `Run #3`，差异保留。

创建稿在同一整页里同时展示两个位置不同的对话框；产品一次打开一个工作区居中的对话框。除上表原始整页对比外，独立组件还按预先声明的原生边界裁剪：手动参考 `(405,102,672,364)`、实际 `(405,285,672,364)`；智能体参考 `(453,516,576,316)`、实际 `(453,309,576,316)`。不缩放、不搜索偏移。四份 `evidence/create*-local-*.json` 单独记录此组件比较，不能替代原始整页指标。手动组件 Light/Dark 为 0.8773% / 0.8381%（原为 2.6581% / 2.6054%）；智能体组件为 4.2787% / 4.0216%，包含当前命令不可用提示和禁用按钮与设计示例的差异。

第 106–109 轮发现验收页和应用顶栏配置不一致：应用任务路由仍使用 168px 紧凑标签，而原稿为 196px。现已统一应用入口、视图标签标题和 WorkPanel 文案，验收页直接挂载生产顶栏及路由。还修正了标签基线、透明度、导航按钮的 16px 图标和横向间距。顶栏区域 pixelmatch 从 Light/Dark 1.1198% / 1.4931% 降至 0.0556% / 0.4549%；严格 RGB 仍为 5.0278% / 4.2500%。`evidence/shell-alignment.json` 保留前后记录，`evidence/desktop-route-checks.json` 验证真实视图切换、196px 标签及 WorkPanel 收起恢复。

第 111–112 轮复现并修复运行中改变 reduced-motion 的遗漏：已有 CSS 颜色过渡会继续播放，退出计时器也仍保留 Peek。共享样式现显式取消过渡和动画，MotionPresence 监听设置变化并清理退出计时器；新增共享组件回归测试。真实 Chromium 记录证明模式切换仍为同一 DOM 的 220ms 宽高变形、Peek J 步进保持 520px 原位、ambient 为 1.4s，减少动态效果后动画为零且退出面板立即卸载。刻度轨的会话轮次名称也改为 `Turn #3`，不再误称 `Run #3`；真实运行仍为 `Run #1`。`check-motion.py` 可重跑上述检查。动效修复前后 18 张整页严格 RGB 零变化，见 `evidence/static-repeat.json`。

## 多尺寸

三个尺寸均检查 Light/Dark：1440×900、1728×1117、2560×1440。全部场景无文档横向溢出，实际可见文字无小于 11px 的字号。完整几何与字号记录见 `evidence/geometry-*.json`。

| 视口      | 全局列宽 | 详情左区 | 详情右栏 |  Peek | 正文阅读宽 |
| --------- | -------: | -------: | -------: | ----: | ---------: |
| 1440×900  |    265px |    810px |    320px | 520px |      720px |
| 1728×1117 |    337px |   1098px |    320px | 520px |      720px |
| 2560×1440 |    545px |   1930px |    320px | 520px |      720px |

右侧检查器距离窗口右边 6px，Peek 距离窗口右边 16px。正文和评论框在扣除右沿 18px 刻度轨后的阅读区居中，列宽自然铺展，字号恒定。新建手动 672×364、智能体 576×316，宽屏不拉伸。`evidence/create-geometry.json` 另记录双模 × 三尺寸 × 两主题的 12 个用例：Created by 保持单行，Actor Picker 起点始终为弹窗 x+92。

## 视觉与交互

- 共享控件、图标、ring-shadow 和标准浮层阴影统一；输入框无 outline/蓝框。工具、思考、文件变更行使用常规字重与弱化灰色。
- 新增复用组件：CommentTriggerChips、IssueAgentHeaderChip、PriorityCheckbox、TaskCommentCard、TaskPill、ThreadMinimap、PullRequestPanel、ExecutionHistogram、ExecutionLogPanel、CreateRunHint、DraftDot、TaskPropertyLabel、FilePickerButton、MotionPresence、CollapsibleRegion；公共组件具备单测与 Storybook。
- View/Filter/Display、批量菜单、属性 Popover、创建属性菜单在 Light/Dark 中逐项展开检查；记录见 `evidence/overlay-geometry.json` 与 `evidence/create-overlay-geometry.json`。展开态没有独立原生 SVG 帧的项目按共享浮层规范验收，不虚构 pixel Diff 基准。
- Peek 200ms 进入/150ms 退出，J/K/H/L 原位步进，Space/Shift+Click 切换；Esc 依次关闭上层 Peek、清除批量选择。
- 拖拽保留原卡尺寸占位，原生预览 scale(1.015)/rotate(-1.2deg)，插入线与放下 180ms；真实拖拽已验证跨列更新。
- 微交互 100ms、浮层 120ms/退出 90ms、面板与创建变形 220ms、树展开 180ms、子任务切换 120ms、评论/回复 140ms、运行中指示 1.4s。
- 创建模式切换保持同一弹窗与草稿；Create another 成功后清空标题/正文及附件、保留属性并聚焦标题。
- 手动创建附件已对接现有文件上传与 `CreateIssueInput.fileIds`：原生文件选择、拖放、粘贴、移除、关闭再打开保留均在 Chromium 中验证。上传时禁用提交，部分失败保留成功文件并展示错误；清空或销毁时取消待上传任务。正文独立滚动，附件不挤掉页脚。相关服务 3 项测试及共享文件选择器测试通过；浏览器证据见 `evidence/attachment-interactions.json` 与 `evidence/create-another-attachments.json`。
- reduced motion 下 Peek 无动画、无退出滞留。首次补齐 1.4s ambient 前后的静态记录保留于 `evidence/motion-static-regression.json`。第 112 轮在 `evidence/motion-checks-latest.json` 再次验证同一弹窗 DOM、220ms 宽高变形、Peek 原位步进、1.4s ambient 及 reduced-motion 清零。最新 `evidence/static-repeat.json` 中第 109/112 轮 18 张整页严格 RGB 完全相同；这表示重复渲染稳定，不表示与 SVG 相等。第 99/100 轮创建组件记录仍保留于 `evidence/static-create-repeat.json`。

## 数据与设计边界

1. 任务关联 PR/检查状态、费用分段、智能体整理并创建任务的专用命令不在当前契约内。生产 UI 不伪造数据或创建成功；智能体创建显示不可用原因。
2. 表情反应移除使其下方内容自然上移；原 SVG 参考保持不变，此差异计入原始指标。
3. SVG 项目色为样例预设色；生产项目色来自目录哈希。进度、运行数、未读数从实际 model 派生，不用设计示例数字覆盖真实值。
4. 全局 ring 默认仍为 0.125px；任务局部按 v3 原生轮廓通过 token 映射为 0.75px 表面、0.85px 控件、0.8px 胶囊、1.15px 子任务复选框，使用两侧半宽 box-shadow，不占盒模型尺寸。2px 中性选中环按用户要求和 Section 04 执行。树连接线保留原稿 1px / 12%（Dark 14%）规则。
5. SVG 中同一帧画出多个 Hover、手工截短文案及双弹窗；真实指针状态和文本截断保留浏览器行为，另用逐项 Hover 截图检查。

## 自动检查

- `pnpm format`、`pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries`：通过。类型检查 10 个包；测试 9 个包，其中 UI 85 个文件/251 项通过，task-board 6 个文件/27 项通过。
- `pnpm test:browser` 的 Storybook Chromium：113 项通过，1 个文件跳过。
- 全量 Playwright 与对照 main 结果见下方最终检查记录；未批量更新旧截图基线。前一轮 main 控制实验有 60 失败/101 通过。该轮截图对照见 `evidence/main-candidate-snapshot-comparison.json`，57 张可配对截图中 40 张与原版完全相同，其余涉及本次更新的共享样式；这不是最终版本全部差异均已免责的结论。

## 复现

```sh
pnpm --filter @batonai/desktop exec vite --config ../../docs/ui-acceptance/task-v3/vite.config.ts --host 127.0.0.1 --port 6328
python3 -m venv /tmp/baton-task-v3/venv
/tmp/baton-task-v3/venv/bin/pip install pillow numpy scikit-image opencv-python pixelmatch
# 通过 ego-browser 创建自己的任务空间，以下用其数字 ID 替换 SPACE。
/tmp/baton-task-v3/venv/bin/python docs/ui-acceptance/task-v3/capture.py --space SPACE --round 1 --reference
/tmp/baton-task-v3/venv/bin/python docs/ui-acceptance/task-v3/compare-regions.py --round 1
/tmp/baton-task-v3/venv/bin/python docs/ui-acceptance/task-v3/compare-scenes.py --round 1
/tmp/baton-task-v3/venv/bin/python docs/ui-acceptance/task-v3/capture-isolated.py --space SPACE --round 1
/tmp/baton-task-v3/venv/bin/python docs/ui-acceptance/task-v3/compare-isolated.py --round 1
/tmp/baton-task-v3/venv/bin/python docs/ui-acceptance/task-v3/capture-create.py --space SPACE --round 1
/tmp/baton-task-v3/venv/bin/python docs/ui-acceptance/task-v3/compare-create.py --round 1
/tmp/baton-task-v3/venv/bin/python docs/ui-acceptance/task-v3/capture.py --space SPACE --round 1 --width 1728 --height 1117
/tmp/baton-task-v3/venv/bin/python docs/ui-acceptance/task-v3/capture.py --space SPACE --round 1 --width 2560 --height 1440
/tmp/baton-task-v3/venv/bin/python docs/ui-acceptance/task-v3/check-motion.py --space SPACE --round 1
```

严格报告复用本机 `~/.codex/skills/ui-screenshot-compare/scripts/compare_ui.py`，与仓库 conversation-stream-v5 的方法一致。仓库保留文本指标、原始来源摘要及复现脚本；临时截图在检查后清理。

## 最终检查记录

第 103 轮历史全量 Playwright：100 通过、61 失败；其中 60 项为旧截图基线差异，1 项为独立对话流字号断言（期望 14.5px，原版 main 实际 13.5px）。第 93 轮用未修改的 main 单独重跑该用例，复现相同失败，证据见 `evidence/checks.json` 的 `main_font_control`；不能据此推断 60 项截图差异都与本次改动无关。本次未更新截图基线。

第 112 轮全量 Playwright 原始结果为 96 通过 / 65 失败：60 项旧截图基线差异、1 项上述对话字号断言、4 项加载超时。第 113 轮以单 worker 原样复跑这 4 项，全部通过；原始全量计数仍保留，不改写为全通过。看板、详情、桌面布局、评论框 38 项在第 112 轮全量运行中通过，Storybook Chromium 113 项通过。默认端口被占用，临时配置只连接本任务的 6338 Storybook 并调整产物路径，检查后移除。标签键盘焦点 story 改为验证设计要求的 2px inset ring 与零 outline；实际键盘焦点截图和计算样式见 `evidence/tab-keyboard-focus.json`，没有更新截图基线。第 112 轮 format、lint、typecheck、test 和 boundaries 均通过。`evidence/checks.json` 保留命令、全量失败与复跑结果，严格视觉验收仍为 `not_passed`。

不能把剩余差异全部归为抗锯齿：其中还包括真实空状态、移除反应后的回流、样例数值/项目色、双弹窗展示位置以及尚未消除的字形、轮廓与合成色差。原设计文件保持不变。

最新 pixelmatch、热力图、diff mask、差异框归档保存在 `/tmp/baton-task-v3/task-board-v3-round-112.zip`，历史轮次保留于 `/tmp/baton-task-v3/final-diff-artifacts.zip`；原始临时截图和中间轮次图片在检查后清理。原始整页 RGB 零差异与已确认移除反应、双弹窗展示稿的产品化存在冲突；本记录保留原始 Diff，不宣称严格验收通过。
