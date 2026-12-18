# #13 原生脚手架演练

在无远程配置的 Git 临时副本从本阶段提交展开，使用 Node 26.13.0、pnpm 10.30.0。不是两个正式工程，不运行微信。

- `pnpm new:app trial-wechat --dry-run` 后 `git status --porcelain` 为空；`--write` 只生成新目录。重复写、路径越界、软链接及模拟部分写失败均按预期失败，既有内容保留。
- `pnpm install --lockfile-only --offline` 后，从空 node_modules 运行 `pnpm install --frozen-lockfile --offline` 通过，复用本机依赖缓存；新应用自动出现在 `pnpm check:repo` 中。命令帮助能展开该应用的预算说明。
- 初始 `pnpm check:generated trial-wechat` 失败且未创建输出目录；显式生成后再用应用命令执行一次，SHA-256 相同。单应用检查通过（生成物 1 项、其余 5 项任务，含生成器依赖）；全仓通过（生成物 3 项、其余 13 项任务）。
- 独立构建准备 9 个运行文件，初始源码 584 / 120000 bytes。温缓存 2/2 命中，改模板应用 WXSS 后只命中生成任务（1/2），构建产物含新增样式。全仓构建 6/6 通过。预算改为 1 byte 时明确失败。
- 两个现有应用的 Git 差异为空；没有提交第三应用、锁文件变化、微信授权或发布内容。
