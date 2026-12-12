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
