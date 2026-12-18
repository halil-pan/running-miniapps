# 架构决策记录

此处解释已采用的决定。当前命令和操作仍以[架构](../architecture.md)及[文档导航](../index.md)为准。
改变会长期影响运行时、数据、发布或规范治理的选择时，由提出者更新决策和受影响入口；小修不必写 ADR。

| 记录 | 结论 |
| --- | --- |
| [0001](0001-workspaces.md) | 在单工作区用 pnpm 与 Turbo 管依赖和任务 |
| [0002](0002-native-and-independent.md) | 两个微信原生工程独立运行、保存数据和发布 |
| [0003](0003-local-design-artifacts.md) | 共享语义源、应用内确定性生成、先查后写 |

## 文档维护

新增应用、命令、Skill、规范或目录改名时，由改动提交的作者同步入口、真实来源、适用范围、命令说明和验收。运行 `pnpm check:repo`；CI 只报告错误，不自动改写规则。检查当前入口、开发 Skill、普通本地 Markdown 链接与标题、直接列出的根命令；实际执行串以命令目录比对为准。不请求外链，不将迁移索引、历史证据、归档或旧计划升格为规则。

参考实践：[OpenAI Harness Engineering](https://openai.com/index/harness-engineering/)、[X Engineering](https://blog.x.com/en/engineering/rebuilding-the-global-town-square-from-scratch)、[Codex AGENTS.md](https://developers.openai.com/codex/guides/agents-md)、[Evaluating AGENTS.md](https://arxiv.org/abs/2602.11988)。这里借鉴短入口、可复核命令、机制测试和产品边界；这些资料不证明本仓的效果，复测方法见[无历史会话验收协议](../agent-blind-protocol.md)。
