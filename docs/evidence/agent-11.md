# 规范变更与设计变量演练（#11）

环境：隔离克隆自本地集成提交 `63e0f77`，从锁文件安装依赖；Node 26.13.0、pnpm 10.30.0。演练改动不进入产品工作区。操作依据：[权威来源与影响清单](../standards.md)。

## 新增触控规则

在临时副本的 [触控与图标规则](../design-system.md) 原有尺寸要求之后，加入「相邻自定义控件的有效热区不得重叠」。没有改应用、主题、导出、生成物或代码。实际命令：`pnpm --silent apps --json`、`git diff --name-only`、`git diff --check`、`pnpm check:repo`；清单包含两个应用，唯一变更为规范文件，检查通过。演练后恢复该文件。

影响：ROTD 固定深色的装备编辑及海报选项等自定义控件、配速浅深色的收藏及分段等自定义控件。原生胶囊、授权、滚轮和键盘按平台；导出图与打印件不适用。新增应用应把该规则加入接入验收；本阶段尚无模板，接入方不得视为已有模板证明。人工矩阵见[共享规范](../standards.md)；这次未点击模拟器或 iOS/Android 真机。静态通过只说明仓库结构有效，不能证明热区尺寸或重叠。

## 修改共享 ink

1. 原样执行 `pnpm check:generated`，两个应用通过。记下两个生成文件的 SHA-256。
2. 仅将 [Token 源](../../packages/design-tokens/tokens.json) 中的共享 `values.ink` 从 `#f8fafc` 改成 `#f7f9fb`。再跑 `pnpm check:generated`，退出码 1，两个产品均报不同；两个文件散列与基线完全一致。
3. 运行 `pnpm generate running-of-the-day`；ROTD 采用新值，配速生成物仍与基线一致。再显式跑 `pnpm generate` 同步配速；配速深色采用新值，浅色覆盖仍为 `#161e27`。
4. 分别执行 `pnpm --filter @running/running-of-the-day generate` 与 `pnpm --filter @running/marathon-pace generate` 绕开 Turbo 回放。两个生成器实际输出 `unchanged`，重复前后散列一致。
5. `pnpm check:generated`、`pnpm check`、`pnpm build` 均通过；执行 58 个 ROTD、90 个配速及 4 个生成器测试。最终差异仅 JSON 和两份应用内生成物，共 3 行更新。没有手改生成物。

| 生成文件所属应用 | 修改前 SHA-256 | 显式生成后 SHA-256 |
| --- | --- | --- |
| running-of-the-day | `9106d277016cc15f6291763540b4c6d11c5b90ceebdd6222d61a29bb52178e5d` | `580122666e636fefa5d0947e9d7dc2a44a647dc1595a9ee2f95495e04298c322` |
| marathon-pace | `ea0232379d5d4f8c0de9e767a207980d13179505e49fac44e358449619a5a620` | `d6730ad2b4ce5c0f50ee0c0fbfa48173726bf186293d935adf0c8e7c1d5a10bf` |

模板若声明消费共享值，继承默认值，不复制配速浅色覆盖；若不消费则不应生成。视觉待验：同一合成记录对比 ROTD 深色和配速明暗主题的正文对比度、禁用与选中色；导出独立，不能从 WXSS 检查推断出图结果。本次未做真机、远程 CI 或发布。
