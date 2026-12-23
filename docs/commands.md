# 命令参考

从仓库根目录执行工作区命令，从应用目录执行应用命令（也可以用 `pnpm --filter <包名> <脚本>`）。

先用 `pnpm run help`、`pnpm run help build`、`pnpm run help marathon-pace check:package`、`pnpm apps` 或 `pnpm run doctor` 查询。需要纯 JSON 时用 `pnpm --silent run help build --json`（`apps`、`doctor` 同理）。

逐条参考：[命令目录](../scripts/command-catalog.json)。`packages` 按 package.json 路径和脚本名查找，`standalone` 按入口路径查找；有 `commandRef` 时沿引用读相同命令记录。每条记录包含工作目录、命令/参数、前置条件、读写范围、失败修复和复验。应用脚本以 package.json 的实际执行串为准；目录中的 `script` 是核对用快照，不是第二个执行入口。

- **`check:repo`** 核对工程结构与说明，不改项目文件；根 `check` 先运行它，再检查生成物。
- **`check:generated` 只读**。失败先检查权威输入，确认预期后运行 `generate`。运行 `build` 前先检查漂移，以免预期诊断被生成步骤覆盖。
- **根 `build` 依赖生成**，准备独立的 `dist/native-wechat/`，不是微信编译包、预览、上传或发布；应用内直接 `build` 使用现有生成文件。
- **`dev` 是 Token 监听**，启动时会生成，并持续写入监听目标的 WXSS，使用 Ctrl+C 停止；它不启动微信开发者工具。
- **`verify:devtools` 不等于真机**。模拟器必须用独立测试工程、合成数据；如没有工具、独立配置或可用端点，记录未验，不绕过。见[验证范围](verification.md)和[发布边界](release.md)。

模板应用可继承命令目录的 profile；新增或改写个别脚本时，只在应用条目补实际差异。用 `pnpm run help new:app` 查预览与创建。

新增、删除、重命名脚本或改变其参数、依赖与副作用时，更新同一命令目录条目；不要复制维护另一份完整清单。

## 公开微信配置保护

公开的 `apps/*/project.config.json` 必须使用 `touristappid`。真实 AppID 保存在被忽略的 `project.private.config.json`。需要修改公开配置才能执行的工具操作应使用隔离副本。

仓库提供 `.githooks/pre-commit`，每个克隆可执行 `git config --local core.hooksPath .githooks` 启用。钩子检查暂存区的公开 AppID 和私有配置文件。也可手动运行 `node scripts/check-staged-config.mjs`。根仓库检查同时校验工作区的公开配置。
