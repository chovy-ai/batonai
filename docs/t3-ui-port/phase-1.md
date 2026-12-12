# 阶段一：挪

> 对应方案 [§3](../t3-ui-port-plan.md#3-阶段一挪)。开工前先读 [`task-card-rules.md`](task-card-rules.md)。

把 T3 Code 的 1101 个文件原样拷进 `vendor/t3code/`，一个字节都不改。不要求能编译。整个阶段是一张卡、一个 PR。

## 任务卡

### V1 把 T3 源码拷进 vendor/t3code

| 栏目 | 内容                                                                                                         |
| ---- | ------------------------------------------------------------------------------------------------------------ |
| 难度 | 机械                                                                                                         |
| 前置 | 无                                                                                                           |
| 输入 | [`phase-1-manifest.tsv`](phase-1-manifest.tsv)、[`tools/t3_vendor.py`](tools/t3_vendor.py)                   |
| 输出 | `vendor/t3code/**`（新增 1103 个文件）、`biome.json`、`scripts/arch/lint-suppressions.mjs`、`.gitattributes` |
| 样板 | 无                                                                                                           |

需要的环境：`git`、Python 3.9 以上、能运行 `pnpm` 的 Node 环境、能访问 GitHub。

**步骤**

1. 准备 BatonAI 分支。在 BatonAI 仓库根目录：

   ```bash
   git fetch origin
   git switch -c codex/v1-vendor-t3code origin/main
   git status --short
   ```

   最后一条命令必须没有输出。有输出说明工作区不干净，停下来问。

2. 记录开工前的检查结果，把四条命令各自的通过或失败情况写下来：

   ```bash
   pnpm lint; pnpm typecheck; pnpm test; pnpm test:boundaries
   ```

3. 准备上游克隆。放在 BatonAI 仓库的同级目录，不要放进仓库里：

   ```bash
   git clone https://github.com/pingdotgg/t3code.git ../t3code-upstream
   git -C ../t3code-upstream cat-file -t 7289d3243567d0331fe58805db17135e15070b1a
   ```

   第二条命令必须输出 `commit`。已经有上游克隆的，把路径换成它，先运行 `git -C <路径> fetch origin`。不需要检出基线提交，脚本直接读 Git 对象库。

4. 确认清单可以复现：

   ```bash
   python3 docs/t3-ui-port/tools/t3_vendor.py build \
     --upstream ../t3code-upstream \
     --check docs/t3-ui-port/phase-1-manifest.tsv
   ```

   必须输出 `ok: docs/t3-ui-port/phase-1-manifest.tsv matches the generated manifest (1101 files)`。输出 `error:` 时停下来问，不要重新生成清单覆盖它。

5. 拷贝：

   ```bash
   python3 docs/t3-ui-port/tools/t3_vendor.py copy \
     --upstream ../t3code-upstream \
     --manifest docs/t3-ui-port/phase-1-manifest.tsv \
     --dest vendor/t3code
   cp docs/t3-ui-port/phase-1-manifest.tsv vendor/t3code/MANIFEST.tsv
   ```

   第一条命令必须输出 `copied 1101 files into vendor/t3code`。`vendor/t3code/MANIFEST.tsv` 是以后要维护的那一份，每改写完一个文件就改它的 `status` 列；`docs/` 里那份冻结不动。

6. 新建 `vendor/t3code/README.md`，内容完全照抄：

   ```markdown
   # T3 Code 源码暂存

   这里是 [T3 Code](https://github.com/pingdotgg/t3code) 的一部分源码，取自提交
   `7289d3243567d0331fe58805db17135e15070b1a`，按 MIT 许可使用，许可原文见 [LICENSE](LICENSE)。

   - 用途：改写 BatonAI 主页面时的对照基准。改写完一个模块，就删掉这里对应的文件。
   - 只读：不修改任何文件的内容，不重新格式化。只允许删除整个文件。
   - 不编译、不检查：本目录不在 pnpm workspace 里，Biome 和架构检查都跳过它。
   - 文件里仍然 import `@t3tools/contracts`、`effect` 等没有拷过来的模块，属于预期。
   - 这是对 T3 Code 源码的非官方使用。BatonAI 不使用 T3 Code 的名称、标识和图标。

   `MANIFEST.tsv` 列出每个文件的上游路径、sha256、所属模块、类型、行数和状态。
   生成、拷贝和校验的命令见 `docs/t3-ui-port/README.md`。
   ```

7. 让 Biome 跳过 `vendor/`。打开 `biome.json`，在 `files.includes` 数组末尾加一项 `"!vendor"`：

   ```diff
          "!**/node_modules",
          "!.tools",
   -      "!**/.turbo"
   +      "!**/.turbo",
   +      "!vendor"
        ]
   ```

8. 让 LINT-01 跳过 `vendor/`。**这一步修改检查脚本，属于方案 [§9 Q6](../t3-ui-port-plan.md#9-确认记录)，动手前先把下面的改前改后发给用户确认。** 确认后打开 `scripts/arch/lint-suppressions.mjs`，在 `skippedDirectories` 里加一项：

   ```diff
      'out',
      'release',
      'packages/proto/src',
   +  'vendor',
    ]);
   ```

9. 让代码评审折叠这个目录。在 `.gitattributes` 末尾加两行：

   ```gitattributes
   # T3 Code source staged for the UI port; see vendor/t3code/README.md.
   vendor/t3code/** linguist-vendored=true
   ```

10. 校验拷贝结果：

    ```bash
    python3 docs/t3-ui-port/tools/t3_vendor.py verify \
      --manifest vendor/t3code/MANIFEST.tsv --dest vendor/t3code
    git add -A
    git status --short | grep -v '^A  vendor/t3code/'
    git ls-files vendor/t3code | wc -l
    ```

    - 第一条必须输出 `ok: 1101 pending files match the manifest, 0 already removed`。
    - 第三条必须只列出三个文件：`M  .gitattributes`、`M  biome.json`、`M  scripts/arch/lint-suppressions.mjs`。
    - 第四条必须输出 `1103`（1101 个上游文件，加 `README.md` 和 `MANIFEST.tsv`）。

11. 运行检查，和第 2 步的记录对比：

    ```bash
    pnpm lint; pnpm typecheck; pnpm test; pnpm test:boundaries
    ```

    不要运行 `pnpm format`。它不应该再碰 `vendor/`，但这一步没有需要格式化的改动，跑它只会增加风险。

12. 提交：

    ```bash
    git commit -m "Stage the T3 Code baseline under vendor/t3code" \
      -m "Card V1, docs/t3-ui-port/phase-1.md. Copies 1101 files from pingdotgg/t3code at 7289d3243567 unchanged."
    ```

**不要做**

- 不要用 `cp -r`、`rsync` 或手工复制代替第 5 步的脚本。脚本按 Git 对象拷贝，不受换行符转换和工作区状态影响。
- 不要拷贝清单以外的文件，包括上游的 `TRADEMARK.md`、图标、`package.json`。
- 不要对 `vendor/` 运行任何格式化、lint 自动修复或编辑器的保存时格式化。
- 不要把 `vendor/` 加进 `pnpm-workspace.yaml`、任何 `tsconfig.json`、`turbo.json` 或 Tailwind 的 `@source`。
- 不要改动 `apps/`、`packages/` 下的任何文件。

**完成标准**

- [ ] `python3 docs/t3-ui-port/tools/t3_vendor.py verify --manifest vendor/t3code/MANIFEST.tsv --dest vendor/t3code` 输出以 `ok:` 开头。
- [ ] `git ls-files vendor/t3code | wc -l` 输出 `1103`。
- [ ] `git diff --stat origin/main -- apps packages` 没有输出。
- [ ] `vendor/t3code/LICENSE` 存在，第一行是 `MIT License`。
- [ ] `git ls-files vendor/t3code | grep -i -E 'wordmark|appicon|trademark'` 没有输出。
- [ ] 四条检查命令的结果与开工前相同。

**停下来问**

| 现象                                                       | 说明                                                                                      |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 第 3 步的 `cat-file` 输出不是 `commit`                     | 克隆里没有基线提交。先 `git -C ../t3code-upstream fetch origin`，仍然没有就停下           |
| 第 4 步输出 `error: … differs from the manifest`           | 脚本规则或基线被改过。不要重新生成清单                                                    |
| 第 5 步输出 `error: vendor/t3code exists and is not empty` | 上一次拷贝留下了残余。确认里面没有别人的工作后删除整个 `vendor/t3code` 再来，不确定就停下 |
| 第 11 步 `pnpm lint` 报出 `vendor/` 下的文件               | 还有别的检查在扫描全仓库。把报错原文写进报告，不要去改那个检查                            |
| 第 11 步出现与 `vendor/` 无关的新失败                      | 主干在你切分支之后变了，或环境问题。把差异写进报告                                        |
| Biome 报 `vendor/t3code/README.md` 的格式问题              | 不会发生（`vendor` 已被忽略）。发生了说明第 7 步没生效                                    |

## 阶段一之后

- `vendor/t3code/MANIFEST.tsv` 的 `status` 列初始全是 `pending`。改写完一个文件并删除它时，把这一行改成 `rewritten`；确定丢弃不改写的，改成 `dropped`。行本身永远不删。
- 任何时候都可以运行 `verify` 检查暂存区：`pending` 的文件必须存在且哈希不变，其它状态的文件必须已经不在。
- 接下来做 [二-0](phase-2-0.md)。
