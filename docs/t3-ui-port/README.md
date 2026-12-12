# T3 Code 主页面移植：执行文档

> 日期：2026-12-12
> 状态：阶段一、二-0、二-1 已细化到可执行；尚未开始实施
> 上层文档：[T3 Code 主页面移植实施方案](../t3-ui-port-plan.md)（下称「方案」）

方案记录决策，这里把决策拆成能照做的步骤。两者冲突时以方案为准，并停下来报告。

## 怎么用

执行任何一张卡之前，按顺序读：

1. [`task-card-rules.md`](task-card-rules.md)：通用规则、停下来问的条件、完成报告的格式。
2. 卡所在的阶段文档。
3. 卡里「输入」列出的文件，以及 [`lookup.md`](lookup.md) 里的替换表。

| 阶段            | 文档                           | 卡数 | 细化程度                                       |
| --------------- | ------------------------------ | ---- | ---------------------------------------------- |
| 阶段一：挪      | [`phase-1.md`](phase-1.md)     | 1    | 命令级，清单已预先生成                         |
| 二-0 设计       | [`phase-2-0.md`](phase-2-0.md) | 8    | 交付物规格。D3、D4、D8 三张要强模型或人来做    |
| 二-1 停放与地基 | [`phase-2-1.md`](phase-2-1.md) | 50   | 任务卡、对照表、样板齐全。3 张控件卡要先出设计 |
| 二-2 至二-6     | 由二-0 的 D8 产出              | —    | 现在写不实：缺接口、落位表和各模块的文案表     |

其余文件：

| 路径                   | 内容                                                                  |
| ---------------------- | --------------------------------------------------------------------- |
| `lookup.md`            | import、颜色、圆角、图标、文案的替换表（覆盖 50 个控件文件）          |
| `phase-1-manifest.tsv` | 阶段一要拷贝的 1101 个文件及其 sha256。脚本生成，冻结不改             |
| `data/`                | 从 T3 源码提取的事实表：控件、部件、文案、图标、类名、token。脚本生成 |
| `tools/t3_vendor.py`   | 生成清单、拷贝、校验                                                  |
| `tools/t3_facts.py`    | 提取事实表                                                            |

## 工具

两个脚本只依赖 Python 3.9 以上的标准库。`t3_vendor.py` 从上游的 Git 对象库按基线提交读取内容，不读工作区。

```bash
# 上游仓库的本地克隆，必须包含基线提交 7289d3243567d0331fe58805db17135e15070b1a
UPSTREAM=../t3code-upstream

python3 docs/t3-ui-port/tools/t3_vendor.py build  --upstream "$UPSTREAM" --check docs/t3-ui-port/phase-1-manifest.tsv
python3 docs/t3-ui-port/tools/t3_vendor.py copy   --upstream "$UPSTREAM" --manifest docs/t3-ui-port/phase-1-manifest.tsv --dest vendor/t3code
python3 docs/t3-ui-port/tools/t3_vendor.py verify --manifest vendor/t3code/MANIFEST.tsv --dest vendor/t3code
python3 docs/t3-ui-port/tools/t3_vendor.py report --upstream "$UPSTREAM"

# 阶段一完成后，--root 指向 vendor/t3code；--module 取清单的模块名，可重复
python3 docs/t3-ui-port/tools/t3_facts.py text     --root vendor/t3code --module A2
python3 docs/t3-ui-port/tools/t3_facts.py classes  --root vendor/t3code --module A2
python3 docs/t3-ui-port/tools/t3_facts.py icons    --root vendor/t3code --baton .
python3 docs/t3-ui-port/tools/t3_facts.py parts    --root vendor/t3code
python3 docs/t3-ui-port/tools/t3_facts.py controls --root vendor/t3code --baton .
python3 docs/t3-ui-port/tools/t3_facts.py tokens   --root vendor/t3code
```

`t3_facts.py` 是文本提取，列出「要看哪些地方」，不能代替读源文件。它的颜色、圆角、任意值三条正则抄自 `scripts/arch/ui-boundaries.mjs` 和 `scripts/arch/ui-content.mjs`，那边的规则变了要同步改。

## 细化时新增的默认决定

写任务卡必须把下面几件事定下来，方案里没有。这里给了默认值，**都还没有经过确认**，对应的卡动手前要先确认。

| 编号 | 事项                                                                 | 默认值                                                                           | 影响的卡         |
| ---- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ---------------- |
| N1   | `packages/ui` 里的自绘图标（其中 66 个与 Lucide 同名）               | 品牌和 Provider 标识留下，其余停放，同名导出改由 Lucide 提供                     | F5               |
| N2   | T3 控件里的 `text-white`、`bg-black/65` 等黑白色类                   | 新增语义色 `on-solid`（恒为白）和 `scrim`（恒为黑），机械替换                    | F2、控件卡       |
| N3   | T3 控件里的任意值圆角，如 `rounded-[calc(var(--radius-lg)-1px)]`     | 新增 `--baton-radius-*-inner` 等 token，机械替换                                 | F2、控件卡       |
| N4   | `switch` 滑块按下时的椭圆圆角没有允许的写法                          | 滑块一直是正圆，记为已知视觉差异                                                 | C-switch、C-menu |
| N5   | 现有 `styles.css` 用 `--color-*: initial` 清空了 Tailwind 默认调色板 | 新 `styles.css` 不清空，因为 T3 的 token 值引用 `var(--color-zinc-900)` 这类变量 | F3               |
| N6   | `ui-messages.ts` 现有约 380 个键几乎都属于旧组件                     | 旧文件停放，新文件只放新控件用到的键                                             | L1、F6           |
| N7   | `packages/ui` 的 Storybook 自建工作台和全部示例页                    | 随旧组件停放，Storybook 回到原生界面，新控件各写一个最小 story                   | L1、控件卡       |
| N8   | 二-1 的 PR 切分                                                      | 四个 PR：停放、地基、控件第一批、控件第二批，每个合入时检查都要通过              | 全部             |
