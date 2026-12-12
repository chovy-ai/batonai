# memory

`@batonai/feature-memory` 提供记忆模块的只读浏览界面与每日整理（Dreaming）配置能力：

- 按 `user` / `repository` / `agent` 分组列出本地记忆目录（`MEMORY.md`、`notes/`、`marks/` 等）与待整理计数。
- 按目录树浏览任意文件并只读预览 Markdown / 纯文本（二进制文件给出提示）。
- 查看每个记忆目录的整理历史、手动触发整理，以及配置整理使用的 provider / model / reasoning effort / 每日整理小时。
