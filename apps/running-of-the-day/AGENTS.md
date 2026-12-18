# ROTD 开发规则

先读[仓库规则](../../AGENTS.md)。这里补充 ROTD 的产品边界。

- FIT 通过微信会话导入，解析、记录、照片与装备都在本机。保留手填路径，不将数据上传或与其他应用关联。开发和验收只用合成或已明确批准的测试数据。
- 产品行为和流程见[文档索引](docs/README.md)，改 FIT 或配图前先读 [FIT 导入](docs/features/fit-import.md) 或[本地照片策略](docs/features/photo-storage.md)。保留既有存储兼容性和预览／导出一致性。
- 界面跟随微信明暗外观，不设置应用内主题开关；保持夜跑海报的独立出图配色。共享设计变量和本地生成文件按[设计规范](../../docs/design-system.md)处理，不手改生成文件，不改变配速应用主题。
- 从仓库根运行 `pnpm check:rotd`；微信开发者工具只打开本应用目录。截图、隐私和真机验收见[真机清单](docs/release/device-checklist.md)，发布以[仓库发布规则](../../docs/release.md)为准。
