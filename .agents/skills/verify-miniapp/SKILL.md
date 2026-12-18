---
name: verify-miniapp
description: 对微信小程序改动选择最小验证范围；收集本地检查、DevTools 截图、真机和未验项的独立证据。适用于回归、视觉验收、隐私或上架前验收。
---

# 验证微信小程序

1. 确认目标产品、提交或工作区差异。按[完成标准](../../../docs/verification.md)决定目标端还是全仓，读应用规则；用 `pnpm run help <app-id> verify:devtools` 查询参数，`pnpm run doctor <app-id>` 诊断本机条件。
2. 本地先按锁安装，运行 `pnpm check <app-id>`；需要构建时再运行 `pnpm build <app-id>`。共享变更按完成标准升级到全仓。构建后的源码工程不等于微信编译包。
3. 验收 UI、截图或导出时只使用合成样本。动手前核对测试工程、隔离身份和输出目录；改动前后选相同输入、语言、窗口宽度和主题。记录提交、进入路径、DevTools 及基础库版本、期望与实测；只截图有关页面、状态与错误。遮掉扫码、账号、文件位置、真实记录和任何标识。
   - ROTD：本项目的模拟脚本会生成临时工程，并隔离测试存储前缀和照片目录。确认只使用该脚本的隔离路径。涉及 FIT 或照片时验证正常／无效／拒绝、回来刷新、预览与实际导出；界面核查明暗与中英文，出图不跟随界面主题或语言。
   - 配速：该脚本连接指定的 `WECHAT_WS`，会主动清空所连模拟器的存储。**仅用确认无用户数据的独立测试 AppID 或隔离工具配置**；换目录不等于数据隔离。不能确定端点和身份时不运行。按范围核对目标／反算、分段、收藏、主题、卡片和打印手环。
4. 工具缺失、端点不明、登录或权限不可用就停止相应测试，记录原因、已过的本地验证和如何复验，不把过往截图当现次结果。脚本模拟的权限与设备模型不证明实机行为。按 [ROTD 真机清单](../../../apps/running-of-the-day/docs/release/device-checklist.md)与[配速验收清单](../../../apps/marathon-pace/docs/acceptance.md)分别列 iOS、Android 待测项。
5. 逐层列通过／失败／未验及证据：本地脚本、远程 CI、DevTools 编译／自动化、iOS 真机、Android 真机。上传、体验、提审、发布另按 [release-miniapp](../release-miniapp/SKILL.md)；本技能不授权执行。配速 [pace-plan](../../../apps/marathon-pace/miniprogram/skills/pace-plan/SKILL.md) 是微信用户的产品功能，不是仓库开发 Skill。
