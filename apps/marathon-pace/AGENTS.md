# 马拉松配速计算器开发规则

先读[仓库规则](../../AGENTS.md)。这里补充配速应用的产品边界。

- 配速、分段、训练和打印导出依赖本应用的规则与数据。[产品文档](docs/README.md)是索引。保留计算和舍入、端上收藏、分享参数及语言兼容；不引用 ROTD 的存储、记录或运行时文件。
- [pace-plan](miniprogram/skills/pace-plan/SKILL.md) 是微信内的产品能力，属于 `app.json` 声明的独立分包，不是仓库开发指令。保持分包独立性与源码包体预算；`pnpm check:pace` 需要 Python 3 执行 420,000 字节源码预算检查，此值不等于微信编译包大小。
- 界面跟随系统明暗主题，保留浅色覆盖及印刷手环边界；按[设计规范](../../docs/design-system.md)维护设计源，不手改生成的 WXSS。
- 从仓库根运行 `pnpm check:pace`；微信开发者工具只打开本应用目录。端上场景见[验收清单](docs/acceptance.md)，发布以[仓库发布规则](../../docs/release.md)为准。
