# 二-0 D1：规范修订稿

> 日期：2026-12-12
> 状态：已确认（2026-12-12，用户授权按方案与默认决定 N1–N8 连续推进）

## 索引表

| 编号 | 说明                                                            | 文件                                       | 生效时机       | 状态                 |
| ---- | --------------------------------------------------------------- | ------------------------------------------ | -------------- | -------------------- |
| R01  | `AGENTS.md` 边线与焦点样式由 ring-shadow 改为实体边框           | `AGENTS.md` L34                            | 二-1 F3        | 已确认（2026-12-12） |
| R02  | `AGENTS.md` 模块索引移除已停放的旧 service                      | `AGENTS.md` L44–116                        | 二-1 L1        | 已确认（2026-12-12） |
| R03  | `design.md` 整体观感与页面结构按 T3 外框重写                    | `design.md` L13–38、L463                   | 二-1 F3        | 已确认（2026-12-12） |
| R04  | `design.md` 输入框焦点样式采用 T3 `outline-ring/50`             | `design.md` L314                           | 二-1 F3        | 已确认（2026-12-12） |
| R05  | `design.md` 颜色与表面按 T3 token 重写                          | `design.md` L331–360                       | 二-1 F2        | 已确认（2026-12-12） |
| R06  | `design.md` 滚动条改为 T3 6px 常显细滚动条                      | `design.md` L362–370                       | 二-1 F3        | 已确认（2026-12-12） |
| R07  | `design.md` 圆角改为 4/6/8/12/16/20px，移除 ring-shadow         | `design.md` L372–413                       | 二-1 F2        | 已确认（2026-12-12） |
| R08  | `design.md` 文字与密度下限放宽到 `text-3xs`（10px）             | `design.md` L415–439                       | 二-1 F3        | 已确认（2026-12-12） |
| R09  | `design.md` 图标改由 `lucide-react` 经 `@batonai/ui/icons` 导出 | `design.md` L441–454                       | 二-1 F5        | 已确认（2026-12-12） |
| R10  | `design.md` 共享组合与视觉基线说明按新框架更新                  | `design.md` L482–530、L660–695             | 二-1 L1 / 二-6 | 已确认（2026-12-12） |
| R11  | `biome.json` 的 `files.includes` 增加 `"!legacy"`               | `biome.json` L117–126                      | 二-1 L1        | 已确认（2026-12-12） |
| R12  | `lint-suppressions.mjs` 的 `skippedDirectories` 加 `'legacy'`   | `scripts/arch/lint-suppressions.mjs` L5–16 | 二-1 L1        | 已确认（2026-12-12） |
| R13  | `ui-boundaries.mjs` 的 `radiusUtility` 增加 `2xl`、`3xl`        | `scripts/arch/ui-boundaries.mjs` L25–26    | 二-1 F2        | 已确认（2026-12-12） |

---

### R01 `AGENTS.md` 边线与焦点样式

| 栏目     | 内容                 |
| -------- | -------------------- |
| 文件     | `AGENTS.md` L34      |
| 生效时机 | 二-1 F3              |
| 状态     | 已确认（2026-12-12） |

改前：

> **Every border line is drawn as a ring shadow with `box-shadow`** ... **A focused input never shows an `outline`**

改后：

> Border lines use Tailwind `border` with semantic `border-border` / `border-input` tokens from `packages/ui/src/tokens.css`. Focused controls use the shared focus ring (`outline-ring/50`, inputs `ring-[3px]`) defined in `packages/ui/src/styles.css`.

理由：方案 D8、D9。

### R11 `biome.json` 跳过 `legacy`

| 栏目     | 内容                  |
| -------- | --------------------- |
| 文件     | `biome.json` L117–126 |
| 生效时机 | 二-1 L1               |
| 状态     | 已确认（2026-12-12）  |

```diff
       "!.tools",
       "!**/.turbo",
-      "!vendor"
+      "!vendor",
+      "!legacy"
     ]
```

理由：方案 D16、§4、Q1。

### R12 `scripts/arch/lint-suppressions.mjs` 跳过 `legacy`

| 栏目     | 内容                                       |
| -------- | ------------------------------------------ |
| 文件     | `scripts/arch/lint-suppressions.mjs` L5–16 |
| 生效时机 | 二-1 L1                                    |
| 状态     | 已确认（2026-12-12）                       |

```diff
   'packages/proto/src',
   'vendor',
+  'legacy',
 ]);
```

理由：方案 §9 Q6。

### R13 `scripts/arch/ui-boundaries.mjs` 圆角允许列表增加 `2xl`、`3xl`

| 栏目     | 内容                                    |
| -------- | --------------------------------------- |
| 文件     | `scripts/arch/ui-boundaries.mjs` L25–26 |
| 生效时机 | 二-1 F2                                 |
| 状态     | 已确认（2026-12-12）                    |

```diff
 const radiusUtility =
-  /^rounded(?:-(?:s|e|t|r|b|l|ss|se|es|ee|tl|tr|br|bl))?(?:-(none|xs|sm|md|lg|xl|full|\(--baton-radius-[\w-]+\)))?$/;
+  /^rounded(?:-(?:s|e|t|r|b|l|ss|se|es|ee|tl|tr|br|bl))?(?:-(none|xs|sm|md|lg|xl|2xl|3xl|full|\(--baton-radius-[\w-]+\)))?$/;
```

理由：方案 §5、§6.3、§9 Q10。

> 注：`scripts/arch/frontend-rules.mjs` 与 `scripts/arch/ui-boundaries.mjs` 均已通过目录扫描动态识别 `packages/features/*`，无需硬编码新 feature 包名。
