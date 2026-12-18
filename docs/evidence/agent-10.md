# #10：以既有命令手工接入第三应用

基线：阶段二集成提交 `63e0f77`。Node 26.13.0、pnpm 10.30.0。使用 Git 归档创建临时副本并独立初始化 Git，初始无 `node_modules`、不共享工作树缓存。没有复制真实 AppID、用户数据或其他应用业务代码。

## 夹具与复现

按[接入清单](../new-app.md)手工新建 `apps/agent-10-fixture/`（未提交夹具），只含一个静态页面。公开配置使用 `touristappid`，`runningApp` 声明微信产品、独立前缀 `agent-10-fixture:`、固定深色与无需 Python。入口 `App({})`，页面 `Page({})` 和单个 view；应用 WXSS 从本地导入 `styles/generated/design-tokens.wxss`。为设计依赖挂上两个 `workspace:*` 开发依赖。复用两应用的原生 lint/build/check 脚本和生成命令，生成命令的应用参数改成夹具名；纯 JS 用 `node --check` 校验入口和页面，另以 `node --test` 核对页面注册。追加 16,384 字节源码预算，`check:package` 同时执行原生检查和独立预算脚本；同步夹具命令说明。没有运行时或账户数据。

| 验收项 | 复现操作 | 实际结果 |
| --- | --- | --- |
| 工程身份、锁、应用发现 | `pnpm install --lockfile-only --offline` 后在无依赖树副本运行 `pnpm install --frozen-lockfile --offline`；运行 `pnpm --silent apps --json`、`pnpm check:repo` | 安装和检查成功；清单包含夹具，没有改工作区 glob；移走夹具项目配置时失败并报告路径、修复和复验命令，恢复后可继续 |
| 独立主题和非静默生成 | `pnpm check:generated agent-10-fixture`；确认无文件，再两次 `pnpm generate agent-10-fixture` | 初始缺文件时非零退出且没写生成目录。显式生成两次后 WXSS 字节相同；SHA-256 为 `9106d277016cc15f6291763540b4c6d11c5b90ceebdd6222d61a29bb52178e5d` |
| 单应用检查、预算和独立构建 | `pnpm check agent-10-fixture`、`pnpm build agent-10-fixture` | 1 个生成物检查、5 个检查任务成功；夹具源码 256 字节，小于声明的 16,384 字节。构建复制 7 个运行时文件，旧两端没有生成 dist |
| 全仓纳入、缓存和隔离 | `pnpm check`、`pnpm build`；对夹具再构建，追加一个 view 后重新构建；核对 dist 及旧应用 Git 差异 | 3 个生成物检查、13 个普通任务、6 个构建相关任务均通过。夹具热构建 2/2 命中；改页面后 1/2 命中，复制任务更新；旧应用源码 Git 差异为空 |
| 规则与待验项 | 从 Skill 查看清单及发布和回滚入口 | 产品身份、存储、主题、隐私、独立预算、构建、回滚和双端真机均有入口。此次不涉及真实 AppID、调试会话或数据；未运行 DevTools 或真机，未上传、设体验、提审或发布 |

这次验证针对本地接入路径，并不证明真实小程序包体、隐私行为或真机兼容性。
