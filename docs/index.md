# 文档导航

先读[仓库规则](../AGENTS.md)，再选当前任务。没有必要预读全部文档。

| 任务 | 当前来源 |
| --- | --- |
| 理解目录、构建和运行时边界 | [工程架构](architecture.md) |
| 开发 ROTD（跑步日报、FIT、装备与分享图） | [ROTD 规则](../apps/running-of-the-day/AGENTS.md)、[产品文档](../apps/running-of-the-day/docs/README.md) |
| 开发马拉松配速计算器 | [配速规则](../apps/marathon-pace/AGENTS.md)、[产品文档](../apps/marathon-pace/docs/README.md) |
| 了解长期工程决定和维护规则 | [架构决策与维护](decisions/README.md) |
| 确认产品共识和适用范围 | [产品原则](product-principles.md) |
| 改界面、内页导航胶囊或设计变量 | [设计规范和生成边界](design-system.md)，再读受影响的应用规则 |
| 交互反馈与过渡 | 按 [#29](https://github.com/halil-pan/running-miniapps/issues/29)，设计时参考 [transitions-dev](../.agents/skills/transitions-dev/SKILL.md) 选取免费模式，评审时用 [transitions-polish](../.agents/skills/transitions-polish/SKILL.md) 复核。项目规范优先，按微信能力适配。两者来自 [transitions.dev 版本 c9e19508](https://github.com/Jakubantalik/transitions.dev/tree/c9e195088f3d7018d29f859e0e6d1d7d8634355a/skills)，仅缩短了前者的入口描述，原文保留在注释中。 |
| 改共享规范、同步设计变量 | [规范来源](standards.md)、[update-standards](../.agents/skills/update-standards/SKILL.md)、[sync-design-tokens](../.agents/skills/sync-design-tokens/SKILL.md) |
| 新增应用 | [new-app](../.agents/skills/new-app/SKILL.md)、[应用接入清单](new-app.md) |
| 查命令和最小验收 | [命令参考](commands.md)、[验证范围](verification.md) |
| 确认验证、发布或回滚的边界 | [verify-miniapp](../.agents/skills/verify-miniapp/SKILL.md)、[release-miniapp](../.agents/skills/release-miniapp/SKILL.md)、[各应用独立发布和回滚](release.md) |
| 查询迁移前的 Issue、PR、设计稿或证据 | [迁移索引](migration-map.md)，仅供溯源，不是现行规范 |

文档维护和归档规则见[仓库规则](../AGENTS.md)。评估新会话能否独立完成任务时使用[无历史会话验收协议](agent-blind-protocol.md)。

启动命令见[仓库 README](../README.md)。产品特有的细节就近维护，共用约束以对应上表的来源为准。
