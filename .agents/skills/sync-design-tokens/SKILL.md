---
name: sync-design-tokens
description: 修改共享设计值或应用主题覆盖、确认消费范围、排查生成 WXSS 漂移时使用。
---

# 同步设计变量

1. 读[设计规范](../../../docs/design-system.md)和[设计源](../../../packages/design-tokens/tokens.json)。运行 `pnpm --silent apps --json`，根据应用清单的 `designThemes`、实际 WXSS 引用和源内覆盖，列出受影响的应用、主题、模板及不适用项。不同产品语义不能只因颜色相同就合并。
2. 先运行 `pnpm check:generated`。如果基线已漂移，核对 Git 差异、权威输入与文件归属，区分当前任务与用户已有改动；未知生成文件不要自动删除，软链接不要跟随。
3. 若需改值，只改权威 JSON 或经确认的产品覆盖，不手改应用内生成的 WXSS。生成前再次运行 `pnpm check:generated`；预期失败时审查目标和原因，确认失败未改生成文件。不要拿 `build` 或 `dev` 代替检查，两者可能先生成。
4. 审核预期后显式运行 `pnpm generate`；仅需目标产物时用 `pnpm generate <应用目录名>`。共享值影响多端时要补齐全体消费者。确认生成内容与批准的源一致、未触及非目标文件，重复生成并比较输出。可查询[命令参考](../../../docs/commands.md)核对副作用。
5. 运行 `pnpm check:generated`、`pnpm check`、`pnpm build`。界面可能变化时，对比同一合成数据下各产品适用的主题和设备；保留有意的浅色覆盖，不声称出图、真机或发布已验。

若只需要修复漂移而没有改变设计值，步骤相同，但不得为匹配错误产物反向修改设计源。
