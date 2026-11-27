# 对话流 v5 视觉验收 · 本次第 6 批

**结论：different，未通过全量视觉验收。置信度高。** 多个最小 owner 已改善，仍存在可见差异、完整 panel 参考和数据缺口；不能给出“一把过”的结论。

[可筛选图册](review.html) · [原始设计 SVG](../../布局/batonai-conversation-stream-spec-v5-2624x4604.svg) · [完整设计栅格](reference/design.png) · [owner 归因](owner-attribution.md) · [最终指标](pass-6-round-3/summary.json)

本次严格执行三轮，每轮 51 场景 × 明暗两套，共 306 组同尺寸截图和 strict/AA diff。先完成 14 组局部模块，再比较第 15 组完整组装页。没有第四轮视觉修复。仓库保留最终轮完整证据；前五批及本次前两轮的全部证据已归档在本机 visualizations/conversation-stream-v5-history。

设计依据：下午提交的 v5 对话流稿及其 v4 组件生成器；原始稿 2624×4604，1 CSS px = 1 image px、DPR 1、本机 Helvetica Neue / Menlo。实际截图前等待字体、资源和两帧布局，禁用动画/caret，DOM 与截图来自同一页面状态；多选框必须通过 aria-checked=true 断言后才能取样。

strict 使用 ui-screenshot-compare 的 pixel-threshold=0；AA 使用 pixelmatch threshold=0.1、includeAA=false。AA 也容忍少量颜色差异，不能把其与 strict 的差值全部解释为抗锯齿。无缩放、配准或移动实际图片以掩盖偏差。

工作区分支 `codex/main-20261127-fresh`，HEAD `d1004f2f3d0460e035942a0cf64aa328b880723a`。本次接续已有未提交改动；未重置工作区、未合并远端更新、未提交或推送。

## 本次根因与修改

- Banner 通用行高与描述字号不符合稿件；修正视觉基线、描述 11.5px、Retry 字重/内边距和 spinner 包装层。
- 审批复用统一密度导致单行/多行排版混用；分别匹配 78/138px，修正代码区、路径行和错误行。
- 问答标签行高、checkbox 文字间距和操作按钮宽度不同；恢复多选 96px，明确选中态，保留真实分页与提交行为。
- 后台行标签用了 10px 而稿件为 9px；修正字号、字重及时间字号。
- 按用户“设计优先”要求，局部 conversation ring 用两侧半宽 shadow 对应 SVG 居中描边；token 集中在 tokens.css，仍使用现有 ring class，全站默认 0.125px 保持。design.md 记录该例外。
- 完整页的额外回合横线移除，紧凑委派标题/摘要间恢复中点和对应字体。

## 关键结果

| 场景            | 主题  | 上批 strict → 最终 strict | 上批 AA → 最终 AA | 最终 SSIM |
| --------------- | ----- | ------------------------: | ----------------: | --------: |
| error           | light |           24.48% → 14.89% |    11.59% → 7.64% |  0.788550 |
| approval        | light |            22.02% → 5.56% |     4.90% → 1.34% |  0.946481 |
| multi-approval  | light |            21.43% → 9.81% |     7.60% → 4.09% |  0.836575 |
| question        | light |           17.64% → 11.02% |     5.08% → 3.21% |  0.881430 |
| multi-question  | light |            22.27% → 6.52% |     7.38% → 1.62% |  0.950269 |
| secret-question | light |           18.60% → 12.66% |     6.61% → 8.00% |  0.634126 |
| banners         | light |           21.10% → 16.35% |     7.98% → 4.87% |  0.788204 |
| assembled       | light |           13.83% → 13.52% |     3.01% → 3.02% |  0.886549 |
| background-item | light |            23.03% → 8.91% |     8.59% → 0.72% |  0.982369 |
| error           | dark  |           24.47% → 14.89% |    11.31% → 7.47% |  0.800205 |
| approval        | dark  |            23.70% → 7.26% |     4.73% → 1.33% |  0.941091 |
| multi-approval  | dark  |           22.31% → 10.75% |     8.33% → 4.01% |  0.833651 |
| question        | dark  |           17.65% → 11.19% |     4.67% → 2.89% |  0.881722 |
| multi-question  | dark  |            22.27% → 6.71% |     7.18% → 1.48% |  0.944638 |
| secret-question | dark  |           42.69% → 34.57% |     6.40% → 8.03% |  0.640210 |
| banners         | dark  |           21.89% → 17.68% |     7.87% → 4.91% |  0.791947 |
| assembled       | dark  |           16.85% → 16.30% |     3.07% → 3.08% |  0.885561 |
| background-item | dark  |            23.09% → 9.34% |     8.60% → 1.10% |  0.980687 |

最终 error 的 AA 高于本次第一轮（4.32% → 7.64%），但低于上批；secret-question 高于上批，明确列为未通过项，不把三轮描述为单调改善。

## 模块覆盖

| 模块                      | 明暗帧数 | 最终 AA 范围 | 结论 / 剩余问题                                                                                                            |
| ------------------------- | -------: | -----------: | -------------------------------------------------------------------------------------------------------------------------- |
| 01 推理                   |        6 |  0.96%–8.01% | 展开高度 137.19px，对参考 136px；流式正文基线和图标仍不同。                                                                |
| 02 命令与终端             |       12 |  1.05%–5.83% | 展开成功/失败高度 110/123px 已对齐，剩余文字、图标、内轮廓差异。                                                           |
| 03 工具 / MCP / 后台行    |        6 |  0.72%–3.80% | 后台标签恢复 9px、标题常规字重、运行时间 10.5px。MCP 字段语法色仍不同。                                                    |
| 04 文件变更 / inline diff |        6 |  1.45%–7.51% | 共享 ring 在对话作用域改为与 SVG 一致的居中描边；inline diff 230px，字体与局部边缘仍有差异。                               |
| 05 回复 / 选区 / 代码     |        2 |  4.03%–4.42% | 共享 ring 生效；正文标题、引用、行高亮和字形仍不同。                                                                       |
| 06 图片 / 错误 / 回合底栏 |       12 |  0.97%–8.70% | 执行错误描述字号已恢复 11.5px，缺 trace_id；最终基线仍偏移。图片元数据无契约。                                             |
| 07 委派 / 通知            |        4 |  2.82%–4.02% | 紧凑委派恢复中点、标题 medium 字重及 11.5px 摘要；完整委派 256px。图标和细节仍不同。                                       |
| 08 审批                   |       10 |  0.83%–7.13% | 单行 78px、多行 138px 已对齐；修复命令内边距、按钮字重、路径/错误行间距。仍有文字与图标差异。                              |
| 09 问答                   |        8 |  0.93%–8.03% | 多选 96px，选中态已断言；单选 168px 对 136px，保留分页/提交行为，推荐字段缺失。私密输入位置仍偏下，其 AA diff 比上轮升高。 |
| 10 用户消息 / 投递        |        8 |  0.66%–6.36% | 投递三态 48px；Steered 37px 对 36px，气泡与字形仍不同。                                                                    |
| 11 队列 / 后台任务        |        4 |  4.91%–6.05% | 队列与后台摘要有证据；暂停/重排全部状态尚未逐帧签收。                                                                      |
| 12 横幅 / 页面状态        |        8 |  0.00%–6.29% | 横幅总高 130px，spinner 行盒回归已修复；文字基线和描边更接近，图标及 Retry 细节仍不同。                                    |
| 13 头部 / 菜单 / 目录     |        8 |  4.21%–6.28% | 菜单和目录实际可操作；项目颜色由路径 hash 决定，与稿件蓝色不同，头部文字/图标仍有偏差。                                    |
| 14 来源 / 历史 / Side     |        6 |  2.59%–5.88% | 来源、历史和 Side 上部同尺寸比较；完整 Side 为 648px，稿件只提供 128px 片段。                                              |
| 15 完整对话流             |        2 |  3.02%–3.08% | 真实 Detail → Transcript → Dock 组装；移除稿件没有的回合横线。仍有 PR 数据、正文排版、滚动条和预览文字差异。               |

## 总高审计

| 场景              | 设计高 | 实际 main 高 |
| ----------------- | -----: | -----------: |
| changes           |     26 |       230.00 |
| question          |    136 |       168.00 |
| steered           |     36 |        37.00 |
| thinking-expanded |    136 |       137.19 |
| side              |    128 |       648.00 |

单行审批 78px、多行审批 138px、多选 96px、横幅组 130px、私密卡片外框 74px 均匹配总高；外框匹配并不表示内部位置通过。

## Panel 及运行验证

| 覆盖                                                            | 实际证据                                                                                                                                             | 结论边界                                                            |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| 推理 / 命令 / MCP / inline diff / 审批 / 问答 / 菜单 / 回合目录 | 三轮明暗逐帧图、DOM 和 strict/AA diff                                                                                                                | 仍有模块表列出的差异                                                |
| Changes / Files / Markdown Preview                              | [Changes](verification/pass-6-changes-filled.png)、[Files](verification/pass-6-files-filled.png)、[Markdown](verification/pass-6-preview-filled.png) | 使用非空真实组件；缺完整设计，不能像素签收                          |
| Web / HTML / PDF                                                | 六张 verification/pass-6-native-*-window.png；[原生状态](verification/pass-6-native-panels.json)                                                     | 生产 WebPreviewService + feature，隔离 Electron profile，fixture IO |
| Image Preview / Zoom                                            | [图片面板](verification/pass-6-image-panel-light.png)、[放大](verification/pass-6-image-zoom-light.png)、明暗与 Escape 关闭                          | 缺完整设计                                                          |
| Side / 单选完整高度                                             | [Side](verification/pass-6-side-full-light.png)、[单选](verification/pass-6-question-full-light.png)                                                 | 不用局部裁切代替整 panel 结论                                       |
| 1440 / 960 / 390 宽度，明暗 × Storybook/应用                    | [12 个响应式结果](verification/pass-6-responsive.json)                                                                                               | 没有文档横向溢出；textarea outline 为 none                          |

原生截图使用窗口捕获，包含 WebContentsView；不以 win.webContents.capturePage 冒充完整原生窗口。PDF初次取样早于插件正文绘制（初始图单独保留）；补等二次加载，并以 computer use 截图20/24（含 OCR）确认明暗 PDF 正文后重取窗口图。最终 native 状态均为 loading=false；[初始日志](verification/pass-6-native-panels.log) 与 [最终日志](verification/pass-6-native-panels-final.log) 均保留。

## 工程验证

- `pnpm format`、`pnpm lint`：见最终对应日志。
- `pnpm typecheck`：10/10 tasks。
- `pnpm test`：9/9 tasks；UI 66 文件 / 207 测试。
- `pnpm test:boundaries`：通过。
- `pnpm build:storybook`：通过。
- `pnpm test:browser`：首次日期 Workbench 失败；隔离复跑通过，全量 Storybook 95/95 通过；Playwright 160 项先通过，剩余 1 项将旧横线断言更新为 v5 的无横线预期后通过（键盘定位及焦点断言仍保留）。
- 无截图基线更新，无 lint/a11y 规则抑制或阈值调整。

[最终 lint](verification/pass-6-lint.log) · [类型](verification/pass-6-typecheck.log) · [单测](verification/pass-6-test-final.log) · [边界](verification/pass-6-boundaries.log) · [构建](verification/pass-6-build-storybook.log) · [首次浏览器](verification/pass-6-browser.log) · [日期隔离重跑](verification/pass-6-date-isolated.log) · [全量 Storybook 重跑](verification/pass-6-storybook-browser-final.log) · [Playwright](verification/pass-6-visual.log) · [定位用例复验](verification/pass-6-visual-recheck.log)

## 阻塞项

- **现存视觉差异**：单选保留分页/提交后总高 168px 对 136px；私密输入框下移约 2px，最终 AA 8.00%/8.03%，比上次 6.61%/6.40% 更差；推理、富文本、图标和头部仍有偏差。三轮已用尽，不能签收。
- **缺完整 panel 设计**：所选 v5 节点没有 Changes、Files、Markdown、Web、HTML、PDF、图片放大层的完整同尺寸展开稿；Side 只有上部 128px。实际已打开和截图，但不能宣称这些 panel 像素一致。
- **缺真实业务数据链**：PR #83、推荐选项、错误 trace_id、图片 PNG/1280×720 元信息未在当前对应接口中提供；未写死数据。视频/超长粘贴消息卡片尚无完整生产接入。
- **截图与验收边界**：全部截图使用真实组件配固定 fixture IO；不是 daemon/provider 端到端。Changes 是 230px 展开块的 26px 头部参考，Side 的完整截图另附，未隐瞒裁切范围。
- **浏览器测试波动**：test:browser 首次在未修改的 date-and-time Workbench 发生可访问名称不匹配；同代码隔离复跑通过，随后全量 Storybook 浏览器复跑 95/95 通过。Playwright 160 项先通过，剩余一项仍要求旧回合横线；按 v5 更新为无横线断言后，键盘定位完整用例复跑通过。未改测试阈值或基线。
