# 二-0：设计

> 对应方案 [§7](../t3-ui-port-plan.md#7-阶段二波次明细) 的「二-0 设计」。开工前先读 [`task-card-rules.md`](task-card-rules.md)。

二-0 不写实现。它产出后面所有波次要照着做的东西：规范怎么改、每个 T3 文件去哪、service 长什么样、每句文案怎么写，最后产出二-2 到二-6 的任务卡。

二-0 是整个移植里判断量最集中的地方。D3、D4、D8 三张卡要由强模型或人来做，其余可以交给任何模型。

## 交付物一览

全部放在 `docs/t3-ui-port/phase-2-0/` 下，接口文件除外。

| 卡  | 交付物                                               | 格式                 | 难度     | 前置     |
| --- | ---------------------------------------------------- | -------------------- | -------- | -------- |
| D1  | `rule-changes.md`：规范修订稿                        | Markdown，改前改后表 | 需要判断 | V1       |
| D2  | `dependencies.md`：依赖清单与许可核实                | Markdown 表          | 机械     | V1       |
| D3  | `landing.tsv`：落位表                                | TSV，801 行          | 需要设计 | V1       |
| D4  | 四个 `*.interface.ts` 和 `interfaces.md`             | TypeScript、Markdown | 需要设计 | D3       |
| D5  | `gaps.md`：能力缺口清单                              | Markdown 表          | 需要判断 | D3、D4   |
| D6  | `text/<模块>.tsv`、`icons.tsv`、`classes.md`：对照表 | TSV、Markdown        | 需要判断 | V1       |
| D7  | `reference/`：T3 的对照截图                          | PNG 与索引           | 机械     | V1       |
| D8  | `phase-2-2.md` 至 `phase-2-6.md`：后续波次任务卡     | Markdown             | 需要设计 | D1 至 D7 |

D1、D2、D3、D6、D7 互不依赖，可以并行。

二-0 整体的完成标准：

- [ ] 上表的交付物全部存在，并通过各卡的完成标准。
- [ ] D1 里每一条规范修订都有用户的确认记录。
- [ ] D3 的落位表覆盖清单里的每一个源文件，没有空着的 `target`。
- [ ] D4 的接口文件通过 `pnpm lint` 和 `pnpm typecheck`。
- [ ] D8 产出的每张卡都符合 [`task-card-rules.md` §9](task-card-rules.md#9-任务卡模板) 的模板，且没有「需要设计」的卡。

## 任务卡

### D1 规范修订稿

| 栏目 | 内容                                                                                                                                                                                 |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 难度 | 需要判断                                                                                                                                                                             |
| 前置 | V1                                                                                                                                                                                   |
| 输入 | 方案 [§5](../t3-ui-port-plan.md#5-规范修订清单)、`AGENTS.md`、`design.md`、`scripts/arch/ui-boundaries.mjs`、`scripts/arch/lint-suppressions.mjs`、`scripts/arch/frontend-rules.mjs` |
| 输出 | `docs/t3-ui-port/phase-2-0/rule-changes.md`                                                                                                                                          |
| 样板 | 下面的表头                                                                                                                                                                           |

这张卡只写修订稿，**不修改任何规范文件和检查脚本**。真正的修改分散在二-1 的卡里，每张卡引用这里的条目编号。

**步骤**

1. 对方案 §5 三张表里的每一行，打开对应文件，找到现行原文。方案给的行号是 2026-12-12 的，以当前文件为准。
2. 每一行写成 `rule-changes.md` 里的一条，格式固定：

   ```markdown
   ### R<编号> <一句话说明>

   | 栏目     | 内容                                           |
   | -------- | ---------------------------------------------- |
   | 文件     | 路径和当前行号                                 |
   | 生效时机 | 哪张卡执行这条修改                             |
   | 状态     | 待确认 / 已确认（日期）                        |

   改前：

   > 逐字抄现行原文。

   改后：

   > 逐字写出修订后的全文，不写「改为类似……」。

   理由：一两句，指向方案的决策编号。
   ```

3. `design.md` 里整节重写的部分（页面结构、颜色与表面、圆角与阴影、文字与密度、共享组合），「改后」写出完整的新章节正文。新正文的数值从 [`data/tokens.tsv`](data/tokens.tsv) 和方案 [§6.3](../t3-ui-port-plan.md#63-主题与-token)、[§6.5](../t3-ui-port-plan.md#65-外框) 取，不凭印象写。
4. 检查脚本的修订，「改前」「改后」写成 diff。必须包含这几条：
   - `scripts/arch/lint-suppressions.mjs` 的 `skippedDirectories` 增加 `'legacy'`（`'vendor'` 已在 V1 加入）。
   - `scripts/arch/ui-boundaries.mjs` 的 `radiusUtility` 允许列表增加 `2xl`、`3xl`。
   - `scripts/arch/ui-boundaries.mjs` 的 `uiApplicationSource` 和 `scripts/arch/frontend-rules.mjs` 的分层表，按 D3 确定的新包名调整。
   - `biome.json` 的 `files.includes` 增加 `"!legacy"`。
5. 把全部条目汇总成文件开头的一张索引表（编号、说明、文件、生效时机、状态），发给用户逐条确认。确认一条，把状态改成「已确认」并写上日期。

**不要做**：不要把多处修改合并成一条。一处原文对应一条，这样可以逐条确认、逐条回退。

**完成标准**

- [ ] 方案 §5 三张表的每一行都能在 `rule-changes.md` 里找到对应条目。
- [ ] 每条的「改前」能在对应文件里 `grep` 到。
- [ ] 没有状态为「待确认」的条目。

**停下来问**：某条修订会让现有的、不在停放范围内的代码违规时（例如渲染进程里留下的启动页），列出受影响的文件再问。

### D2 依赖清单与许可核实

| 栏目 | 内容                                                                                                                       |
| ---- | -------------------------------------------------------------------------------------------------------------------------- |
| 难度 | 机械                                                                                                                       |
| 前置 | V1                                                                                                                         |
| 输入 | 上游克隆在基线提交的 `apps/web/package.json`、`pnpm-lock.yaml`、`patches/`、`apps/web/deps/`；`vendor/t3code/MANIFEST.tsv` |
| 输出 | `docs/t3-ui-port/phase-2-0/dependencies.md`                                                                                |
| 样板 | 无                                                                                                                         |

**步骤**

1. 列出清单内源文件 import 的全部第三方包。在 BatonAI 仓库根目录运行：

   ```bash
   grep -rhoE "from \"[^\"./~][^\"]*\"" vendor/t3code/apps vendor/t3code/packages \
     --include='*.ts' --include='*.tsx' \
     | sed -E 's/from "(@[^/"]+\/[^/"]+|[^/"]+).*/\1/' | sort | uniq -c | sort -rn
   ```

2. 去掉不会带过来的：`@t3tools/*`、`effect`、`@effect/*`、`gt-react`、`gt-i18n`、`zustand`、`@tanstack/react-router`、`@clerk/*`。
3. 剩下的每个包填一行：

   | 列             | 怎么填                                                                                |
   | -------------- | ------------------------------------------------------------------------------------- |
   | 包名           | 第 1 步的输出                                                                         |
   | 引用文件数     | 第 1 步的计数                                                                         |
   | T3 基线版本    | 上游 `pnpm-lock.yaml` 里 `apps/web` 条目下该包 `version:` 的值，取括号前的部分        |
   | BatonAI 现状   | 在 `packages/*/package.json`、`apps/*/package.json` 里搜索；没有就写「无」            |
   | 落到哪个包     | 基础控件和纯展示用的落 `packages/ui`；只有会话逻辑用的落 `packages/session-base`      |
   | 许可           | `npm view <包名>@<版本> license` 的输出                                               |
   | 上游有补丁     | 上游 `patches/` 下有同名补丁文件，或 `pnpm-lock.yaml` 里该包带 `patch_hash`，写「有」 |
   | 首次使用的波次 | 引用它的文件在 `MANIFEST.tsv` 里的模块，对照方案 §7 的波次表                          |

4. 版本规则：BatonAI 已经有同一个包且主版本相同的，沿用 BatonAI 的版本；否则用 T3 基线版本，写成不带 `^` 的精确版本。
5. 许可不是 MIT、Apache-2.0、BSD、ISC 之一的，在表下单独列出，停下来问。

写这份规格时已经核实的三件事，直接抄进 `dependencies.md`，不必重查：

| 包                 | 事实                                                                                                                                                                                                  | 处理                                                                                                    |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `@pierre/words`    | 上游以本地压缩包引入（`apps/web/deps/pierre-words-0.2.2-t3.4-7c04b7f1.tgz`），版本 `0.2.2-t3.4`，许可 Apache-2.0，源自 `pingdotgg/pierre` 的 `fork/t3-words` 分支。npm 上的同名包没有这个分支加的选项 | 方案 Q7 的两个选项（带上压缩包，或改用 `unified` / `remark`）在这张卡里列出各自要改的文件数，交用户决定 |
| `@legendapp/list`  | 基线版本 3.9.0，上游对它打了 pnpm 补丁                                                                                                                                                                | 带上补丁文件，放进 BatonAI 的 `patches/`，并在 `pnpm-workspace.yaml` 的 `patchedDependencies` 登记      |
| `@daypicker/react` | 基线版本 10.0.1。BatonAI 现在用的是 `react-day-picker` 10.0.2，两者是同一个库的新旧包名                                                                                                               | 换成 `@daypicker/react`，随 `calendar` 控件一起处理                                                     |

**完成标准**

- [ ] 第 1 步输出里的每个包，要么在表里，要么在第 2 步的排除列表里。
- [ ] 表里每一行的八列都填了。
- [ ] `@pierre/words` 的处理方式有用户的决定。

### D3 落位表

| 栏目 | 内容                                                                                                                                                                                                                              |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 难度 | 需要设计                                                                                                                                                                                                                          |
| 前置 | V1                                                                                                                                                                                                                                |
| 输入 | `vendor/t3code/MANIFEST.tsv`、清单里的全部源文件、方案 [§6.1](../t3-ui-port-plan.md#61-词汇对照)、[§6.2](../t3-ui-port-plan.md#62-分层落位)、[§6.7](../t3-ui-port-plan.md#67-能力对照)、[§6.8](../t3-ui-port-plan.md#68-空壳触点) |
| 输出 | `docs/t3-ui-port/phase-2-0/landing.tsv`、`docs/t3-ui-port/phase-2-0/landing.md`                                                                                                                                                   |
| 样板 | [`data/c1-parts.tsv`](data/c1-parts.tsv) 是 C1 模块已经做好的落位，粒度到部件                                                                                                                                                     |

落位表回答一个问题：清单里的每个 T3 源文件，改写以后变成 BatonAI 的哪些文件，或者为什么不要了。后面每张改写卡的「输入」和「输出」都从这张表里取。

**`landing.tsv` 的列**

| 列            | 取值                                                                                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `path`        | 上游路径，与 `MANIFEST.tsv` 一致                                                                                                                             |
| `module`      | 与 `MANIFEST.tsv` 一致                                                                                                                                       |
| `lines`       | 与 `MANIFEST.tsv` 一致                                                                                                                                       |
| `role`        | `view`（含数据获取的组件）、`presentation`（只收 props 的组件）、`logic`（纯函数、状态）、`store`（zustand 或 atom）、`glue`（只是把别的东西接起来）、`type` |
| `layer`       | `ui`、`session-base`、`conversation-list`、`conversation`、`shell`、`data-service`、`drop`                                                                   |
| `target`      | 目标目录，仓库相对路径。一个文件拆到多处时用分号分隔。`layer` 为 `drop` 时留空                                                                               |
| `wave`        | 方案 §7 的波次编号，例如 `2-3a`                                                                                                                              |
| `split`       | 超过 200 行的 `.tsx`、或一个文件里有多种 `role` 时，写拆分成几个文件；否则写 `1`                                                                             |
| `drop_reason` | `layer` 为 `drop` 时必填，取值见下表                                                                                                                         |
| `notes`       | 依赖的缺口编号（D5）、空壳触点、和别的文件合并等                                                                                                             |

行的集合必须与 `MANIFEST.tsv` 里 `kind` 为 `source` 的行完全相同（801 行：Web 691，包 110），顺序相同。测试、样式、文案、许可不进落位表。

**`layer` 怎么定**，从上往下，第一条符合的生效：

| 条件                                                                                           | `layer`                          |
| ---------------------------------------------------------------------------------------------- | -------------------------------- |
| 只为方案 D5、D6 列出的不做或空壳功能服务，且没有别的 P0 文件 import 它的非类型导出             | `drop`                           |
| 模块为 C1                                                                                      | `ui`（已由 `c1-parts.tsv` 给出） |
| 不 import `@effect/atom-react`、`~/state/`、`~/rpc/`、任何 `*Store`，只通过 props 拿数据的组件 | `ui`                             |
| 不含 JSX、不读写任何 store 的纯函数，且只被 `ui` 层的文件使用                                  | `ui`                             |
| 属于「一个会话」：时间线、行投影、滚动跟随、Composer、队列、审批问答、消息与工具行的容器       | `session-base`                   |
| 属于侧栏：会话列表、分区、行状态、草稿区、搜索、行菜单                                         | `conversation-list`              |
| 属于会话页：头部、模型与权限选择、详情面板、会话页组装                                         | `conversation`                   |
| 路由、区域布局、右侧面板宿主、命令面板外壳、全局对话框宿主                                     | `shell`                          |
| 只是在客户端持久化展示偏好（宽度、折叠状态、最近使用）                                         | `data-service`                   |

一个文件同时符合两条时（典型的是大文件里展示和逻辑混在一起），`target` 写多个，`split` 写拆分数，并在 `landing.md` 里为它写一段拆分说明。

**`drop_reason` 的取值**

| 取值           | 含义                                                       |
| -------------- | ---------------------------------------------------------- |
| `not-in-scope` | 方案 D6 的不做项                                           |
| `shell-only`   | 方案 D5 的空壳，P0 只留外观                                |
| `no-backend`   | 方案 §6.7 里 daemon 没有对应能力，且 P0 的处理是「不出现」 |
| `t3-binding`   | T3 的数据绑定、i18n 包装、运行时主题，BatonAI 有自己的实现 |
| `brand`        | T3 的名称、标识                                            |
| `merged`       | 内容并入另一个文件，`notes` 写并入哪里                     |

**`landing.md` 的内容**

1. 各 `layer` 的文件数和行数汇总，各波次的文件数和行数汇总。
2. 每个新包的目录结构（到二级目录）。
3. 五个最大的文件（`ChatComposer.tsx`、`composerDraftStore.ts`、`ChatView.tsx`、`Sidebar.tsx`、`MessagesTimeline.logic.ts`）各一节：按职责列出它包含的部分、每部分的行范围、去向。
4. 全部 `split` 大于 1 的文件的拆分说明。

**步骤**

1. 用 `MANIFEST.tsv` 生成骨架：保留 `path`、`module`、`lines` 三列，其余留空。
2. C1 模块的行直接填：`layer` 为 `ui`，`target` 取 `c1-parts.tsv` 里该文件的目标目录，`wave` 为 `2-1`。
3. 包里的 110 个文件：读文件头的 import，全部是纯函数的填 `logic`，`layer` 按使用它的 Web 文件决定。
4. 其余文件逐个读。不要只看文件名。
5. 自查，三条命令都不应有输出：

   ```bash
   # 行集合与清单一致
   diff <(awk -F'\t' 'NR>1 && $4=="source"{print $1}' vendor/t3code/MANIFEST.tsv) \
        <(awk -F'\t' 'NR>1{print $1}' docs/t3-ui-port/phase-2-0/landing.tsv)
   # 没有空的 layer，非 drop 的行都有 target
   awk -F'\t' 'NR>1 && ($5=="" || ($5!="drop" && $6==""))' docs/t3-ui-port/phase-2-0/landing.tsv
   # drop 的行都有原因
   awk -F'\t' 'NR>1 && $5=="drop" && $9==""' docs/t3-ui-port/phase-2-0/landing.tsv
   ```

**不要做**

- 不要按 T3 的目录结构平移。方案 D3：按 T3 的 UI 搭框架，但代码结构遵守 BatonAI 的分层。
- 不要为了少拆文件而把含数据获取的组件放进 `ui`。
- 不要新增方案 §6.2 以外的包。确实需要时停下来问。

**完成标准**

- [ ] 第 5 步的三条命令没有输出。
- [ ] `landing.md` 的四部分齐全，五个大文件各有一节。
- [ ] `drop` 的行数和行数合计写在 `landing.md` 开头，并说明它占清单的比例。

**停下来问**：某个文件服务的功能在方案 §6.7 里查不到（既不在做实、也不在不出现）时。

### D4 service 接口

| 栏目 | 内容                                                                                                                                                                                                                                        |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 难度 | 需要设计                                                                                                                                                                                                                                    |
| 前置 | D3                                                                                                                                                                                                                                          |
| 输入 | 方案 [§6.6](../t3-ui-port-plan.md#66-service-接口草案)、[§6.7](../t3-ui-port-plan.md#67-能力对照)；`landing.tsv`；`packages/data-service/src/*/*.interface.ts`；`docs/architecture.md` §7.6–§7.12；`legacy/` 里旧的三个接口文件（只作参考） |
| 输出 | 四个接口文件（路径见下）、`docs/t3-ui-port/phase-2-0/interfaces.md`                                                                                                                                                                         |
| 样板 | `packages/data-service/src/daemon-info-data/daemon-info-data.interface.ts`；feature 的写法看 `legacy/packages/features/daemon-status/src/daemon-status/daemon-status.interface.ts`                                                          |

| 接口                       | 文件                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| `ISessionBaseService`      | `packages/session-base/src/session-base/session-base.interface.ts`                         |
| `IConversationListService` | `packages/features/conversation-list/src/conversation-list/conversation-list.interface.ts` |
| `IConversationService`     | `packages/features/conversation/src/conversation/conversation.interface.ts`                |
| `IShellService`            | `apps/desktop/src/renderer/shell/shell.interface.ts`                                       |

这张卡在二-1 的 L1（停放旧代码）合入之后才能落文件，因为同名的旧包那时才移走。设计可以提前做，先写在 `interfaces.md` 里。

**设计方法**（`AGENTS.md` 的「Solution design」）：从模块的横截面出发，不沿着某一个功能从上往下切。

1. 对每个 service，先列出它的全部调用者。来源是 `landing.tsv` 里 `layer` 等于该 service 所在包、`role` 为 `view` 的全部行。
2. 对每个调用者，列出它要读的状态和要发的命令。来源是 T3 源文件里的 `useAtomValue`、`use*Store`、`useAtomCommand`、RPC 调用。
3. 合并同义项，用方案 §6.1 的词汇命名，得到 model 的字段和 service 的方法。
4. 每个方法对到 `IAgentConversationDataService`、`IProviderDataService`、`IDelegationDataService`、`IFileDataService` 的现有方法。对不上的，要么是只在客户端的状态（归 model），要么是能力缺口（记给 D5）。

**接口文件的硬性要求**

- 遵守 `docs/architecture.md` §7.6 的写法：`createDecorator` 的 service ID、只读 model、JSDoc 说明输入输出、错误、并发、副作用（TS-DOC-01 会检查）。
- model 的类型只引用 data-service 导出的领域类型，不定义转换后的 view-model。派生值写成 getter 或纯函数。
- 方法名、字段名、枚举值使用 `docs/architecture.md` §9.8 的词。需要新词时停下来问。
- 不出现 T3 的词：thread、run、environment、checkpoint、projection。
- 接口文件里不写实现，不 import `impl/`。

**`interfaces.md` 的内容**

1. 每个 service 一节：职责一句话、调用者列表、model 字段表、方法表（方法、参数、返回、对应的 data-service 方法、失败时的行为）。
2. 追溯表：方案 §6.7 里 P0 处理为「做实」的每一行，对到哪个 service 的哪个成员。
3. 状态归属表：T3 的每个 zustand store 和每组 atom（来源是 `landing.tsv` 里 `role` 为 `store` 的行），它的每个字段归哪个 service 的 model，或者丢弃。
4. 持久化表：哪些状态要跨重启保留，各自走哪个展示数据服务。

**完成标准**

- [ ] 四个接口文件存在，`pnpm lint` 和 `pnpm typecheck` 通过。
- [ ] 追溯表覆盖方案 §6.7 的每一个「做实」行，没有空格。
- [ ] 状态归属表覆盖 `landing.tsv` 里每一个 `role` 为 `store` 的文件。
- [ ] `grep -n -i -E 'thread|\brun\b|environment|checkpoint' <四个接口文件>` 没有输出。
- [ ] 接口评审通过（由用户或指定的评审者确认）。

### D5 能力缺口清单

| 栏目 | 内容                                                                                                                      |
| ---- | ------------------------------------------------------------------------------------------------------------------------- |
| 难度 | 需要判断                                                                                                                  |
| 前置 | D3、D4                                                                                                                    |
| 输入 | 方案 [§6.7](../t3-ui-port-plan.md#67-能力对照)、[§6.8](../t3-ui-port-plan.md#68-空壳触点)；`landing.tsv`；`interfaces.md` |
| 输出 | `docs/t3-ui-port/phase-2-0/gaps.md`                                                                                       |
| 样板 | 无                                                                                                                        |

**步骤**

1. 方案 §6.7 里 daemon 一列为「无」或「部分」的每一行，写成一条缺口，编号 `G01` 起。
2. D4 第 4 步里对不上 data-service 方法的每一项，追加为缺口。
3. 每条缺口填：

   | 栏目             | 内容                                                               |
   | ---------------- | ------------------------------------------------------------------ |
   | T3 的界面能力    | 抄方案 §6.7                                                        |
   | 涉及的 T3 文件   | `landing.tsv` 里的路径                                             |
   | P0 的界面表现    | 四选一：不出现、外观保留但不可点、外观保留走简化行为、本地近似实现 |
   | 简化行为的定义   | 选了后两项时必填，写清楚点击后发生什么                             |
   | 所需 daemon 能力 | 接口层面的一句话，例如「`ListConversations` 支持按正文搜索」       |
   | 受影响的卡       | D8 产出后回填                                                      |

4. 方案 §6.8 的每个空壳触点同样各写一条，编号 `S01` 起。

**完成标准**

- [ ] 方案 §6.7 的「无」「部分」行、§6.8 的每一行都有对应条目。
- [ ] 没有「P0 的界面表现」为空的条目。

### D6 对照表定稿

| 栏目 | 内容                                                                            |
| ---- | ------------------------------------------------------------------------------- |
| 难度 | 需要判断                                                                        |
| 前置 | V1                                                                              |
| 输入 | `vendor/t3code/`；[`lookup.md`](lookup.md)；`design.md` 的「文案」一节          |
| 输出 | `docs/t3-ui-port/phase-2-0/text/<模块>.tsv`（10 个）、`icons.tsv`、`classes.md` |
| 样板 | [`lookup.md`](lookup.md) 的 C1 文案表、颜色表、圆角表                           |

二-1 的对照表只覆盖 C1 的 50 个控件。这张卡把同样的表扩展到 P0 的全部模块。

**文案表**

1. 对 A1、A2、A3、A4a、A4b、A5、A6、A7、A8、A10 十个模块各运行一次：

   ```bash
   python3 docs/t3-ui-port/tools/t3_facts.py text --root vendor/t3code --module A2 \
     > docs/t3-ui-port/phase-2-0/text/a2.tsv
   ```

2. 脚本输出七列：`module`、`file`、`line`、`form`、`context`、`english`、`upstream_zh`。在后面追加四列并逐行填写：

   | 列         | 怎么填                                                                                   |
   | ---------- | ---------------------------------------------------------------------------------------- |
   | `decision` | `keep`，或 `drop`（所在文件在 `landing.tsv` 里是 `drop`，或这句文案属于不出现的功能）    |
   | `key`      | camelCase。同一个包内同一句英文用同一个键。以所属区域开头，例如 `sidebarNewConversation` |
   | `zh_cn`    | 以 `upstream_zh` 为初稿，按下面的规则改写                                                |
   | `en_us`    | 以 `english` 为初稿，只替换词汇（thread 改 conversation 等）                             |

3. `zh_cn` 的改写规则，逐条应用：
   - 词汇按 `design.md` 的术语表：会话、聊天改「对话」；Agent、助手改「智能体」；子代理改「子智能体」；后台、守护进程改「本地服务」；Provider 不翻译。
   - 侧边栏改「侧栏」。
   - 中文和英文、数字之间加一个半角空格；中文旁边用全角标点；省略号用「…」。
   - 进行中的状态写成「…中…」，例如「加载中…」。
   - 按钮以动词开头，2 到 6 个字。
   - `upstream_zh` 为空的（脚本没对上译文），自己翻译，并在行尾的 `notes` 列写 `new`。
4. 带变量的文案，`english` 列里是 `{name}` 形式，`zh_cn` 和 `en_us` 保持同名变量。
5. `form` 为 `<T>` 的行来自 JSX，可能含内联元素。脚本只给出纯文本；需要内联元素的，改写时拆成多个键，在 `notes` 写明。

**图标表**

1. 运行 `python3 docs/t3-ui-port/tools/t3_facts.py icons --root vendor/t3code --baton . > docs/t3-ui-port/phase-2-0/icons.tsv`。
2. 与二-1 的 F5 已经导出的集合对比，列出还没有导出的图标，写在 `icons.tsv` 之后的一张卡里统一补进 `packages/ui/src/icons.ts`。

**类名表**

1. 对十个模块各运行一次 `t3_facts.py classes`。
2. 合并去重，按 `rule` 分三节写进 `classes.md`：
   - `color`、`radius`：能套用 [`lookup.md`](lookup.md) 里的替换规则的，写「按规则」；套不上的逐个给出替换写法，需要新 token 的列出 token 名和取值。
   - `arbitrary`：这是视图层才受限的规则（UI-ARBITRARY-01）。每个取值给出三种处理之一：换成 Tailwind 的刻度类、换成 `(--baton-*)` 写法并新增 token、把这段样式下沉成 `packages/ui` 里的组件。

**完成标准**

- [ ] 十个文案表存在，`decision` 为 `keep` 的行 `key`、`zh_cn`、`en_us` 都不为空。
- [ ] 同一个 `key` 在同一个文件里只对应一组译文。
- [ ] `classes.md` 里没有标着「待定」的取值。

**停下来问**：一句文案涉及术语表里没有的产品概念时。先补术语表（需要用户确认），再写文案。

### D7 对照基准截图

| 栏目 | 内容                                                                                             |
| ---- | ------------------------------------------------------------------------------------------------ |
| 难度 | 机械                                                                                             |
| 前置 | V1                                                                                               |
| 输入 | 上游克隆；上游的 `docs/operations/00_development.md`；方案 [§8.2](../t3-ui-port-plan.md#82-验收) |
| 输出 | `docs/t3-ui-port/phase-2-0/reference/`（截图）、`reference/README.md`（索引）                    |
| 样板 | 无                                                                                               |

改写的验收靠并排对比。这张卡先把 T3 一侧的截图固定下来，后面每张卡都拿它当基准。

**步骤**

1. 在上游克隆旁边为基线提交建一个 worktree，按上游的开发文档安装依赖并启动 Web 开发版。使用上游自带的 `Replay (dev)` provider，不接真实 provider。
2. 依次打开方案 §8.2 列出的八个 devReplay 场景：`showcase`、`todo-list`、`approval`、`question`、`multi-turn`、`command-output`、`bench-heavy`、`bench-stream`。
3. 每个场景在两种主题（亮、暗）、两个视口（1440×900、1024×768）下截整页图，另外截下表列出的局部。文件名 `<场景>-<主题>-<宽度>-<区域>.png`。

   | 区域       | 截什么                                       |
   | ---------- | -------------------------------------------- |
   | `full`     | 整个窗口                                     |
   | `sidebar`  | 侧栏，含展开一个项目分组                     |
   | `header`   | 会话列头部                                   |
   | `timeline` | 时间线里各类行各一处，工具行展开和收起各一张 |
   | `composer` | Composer 空态、有内容、带附件、菜单打开      |
   | `details`  | 详情面板                                     |
   | `overlays` | 模型选择器、行菜单、对话框各一张             |

4. 控件的基准另截一组：对 [`data/c1-controls.tsv`](data/c1-controls.tsv) 里每个 `components` 大于 0 的控件，在 T3 里找一处使用它的界面，截亮、暗各一张，文件名 `control-<目录>-<主题>.png`。
5. `reference/README.md` 写一张索引表：文件名、场景、主题、视口、区域、截图时的操作步骤。

**不要做**：截图只在仓库内作对照，不用于对外材料。除裁剪外不做任何处理。

**完成标准**

- [ ] 八个场景、两种主题、两个视口的 `full` 截图齐全，共 32 张。
- [ ] 索引表里的每一行都有对应文件，每个文件都在索引表里。

**停下来问**：上游开发版起不来，或某个场景不存在。写明看到的报错，不要换别的场景顶替。

### D8 后续波次的任务卡

| 栏目 | 内容                                                                                                                                                                                          |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 难度 | 需要设计                                                                                                                                                                                      |
| 前置 | D1 至 D7                                                                                                                                                                                      |
| 输入 | D1 至 D7 的全部交付物；方案 [§7](../t3-ui-port-plan.md#7-阶段二波次明细)、[§8](../t3-ui-port-plan.md#8-模块改写规程与验收)；[`phase-2-1.md`](phase-2-1.md) 作为格式样板                       |
| 输出 | `docs/t3-ui-port/` 下的 `phase-2-2.md`、`phase-2-3a.md`、`phase-2-3b.md`、`phase-2-3c.md`、`phase-2-4a.md`、`phase-2-4b.md`、`phase-2-4c.md`、`phase-2-4d.md`、`phase-2-5.md`、`phase-2-6.md` |
| 样板 | [`phase-2-1.md`](phase-2-1.md)                                                                                                                                                                |

**每个波次的文档必须包含**

1. 卡片清单：卡号、标题、难度、前置、输出文件数。
2. PR 切分。
3. 每张卡，按 [`task-card-rules.md` §9](task-card-rules.md#9-任务卡模板) 的模板。
4. 这个波次的样板：至少一个完整写出来的逻辑文件（service 或 model 的一个切片，带测试）和一个完整写出来的视图文件。
5. 这个波次的验收：对照 D7 的哪些截图，操作链走哪几步。

**怎么切卡**

| 规则                                                                                         | 原因                     |
| -------------------------------------------------------------------------------------------- | ------------------------ |
| 先逻辑后视图。每个波次的头几张卡是 model、service、manager 和它们的测试                      | `AGENTS.md`：先写逻辑    |
| 逻辑卡以接口的一组成员为单位，例如「队列的读取与六个队列命令」                               | 一张卡能独立测试         |
| 展示组件卡以 `landing.tsv` 里 `target` 相同的一组文件为单位                                  | 一张卡的输出在同一个目录 |
| 视图卡在它用到的逻辑卡和展示组件卡之后                                                       | 视图只做连接             |
| 一张卡的输出不超过 25 个文件                                                                 | 一次评审能看完           |
| 大文件（`split` 大于 1）单独成卡，卡里抄 `landing.md` 的拆分说明，逐部分给出行范围和目标文件 | 拆分是最容易出错的地方   |
| 每张卡的「输入」写到文件，逻辑卡还要写到 T3 文件里的函数名                                   | 弱模型不会自己去找       |
| 每张卡结尾都有一步：删除 `vendor/t3code/` 里已经改写完的文件，更新 `MANIFEST.tsv` 的状态列   | 方案 §8.1 第 7 步        |

**怎么把「需要设计」消掉**

D8 产出的卡里不允许有「需要设计」。遇到需要设计的地方，D8 的执行者自己把设计做掉，写进卡里：

- 状态放在哪个 model、字段叫什么：从 D4 的状态归属表抄。
- 一个 T3 hook 拆成 service 方法和组件内的 UI 状态：在卡里写出拆分后的函数签名。
- T3 的行投影、发送逻辑这类需要重新推导的算法（方案 §10 第三条风险）：先由 D8 的执行者写出并通过测试，作为该波次的样板提交；卡只负责在它上面接视图。

**完成标准**

- [ ] 十个波次文档齐全。
- [ ] `landing.tsv` 里 `layer` 不为 `drop` 的每一行，都出现在某一张卡的「输入」里；`drop` 的每一行，都出现在某一张卡的删除步骤里。
- [ ] 全部卡里没有难度为「需要设计」的。
- [ ] 每个波次有样板，样板文件通过 `pnpm lint`、`pnpm typecheck`、`pnpm test`。
