# #12 验收记录：验证与发布流程

基线 `63e0f77`，本地隔离工作区。这里只记录本次实测或明确标记的演练；不复用迁移截图当新证据。

## 双产品验收演练

从仓库根执行 `pnpm install --frozen-lockfile`。分别按 [verify-miniapp](../../.agents/skills/verify-miniapp/SKILL.md) 查询 `pnpm run doctor <app-id>` 和 `pnpm run help <app-id> verify:devtools`；再运行 `TURBO_FORCE=true pnpm check <app-id>` 与 `TURBO_FORCE=true pnpm build <app-id>`。

| 产品 | 实跑本地结果 | 模拟器命令及截图条件演练（未执行模拟器） | 真机待验 |
| --- | --- | --- | --- |
| `running-of-the-day` | 58/58 产品测试，生成器 4/4；构建准备 204 个运行时文件 | `pnpm --filter @running/running-of-the-day run verify:devtools` 使用临时工程与独立测试存储。计划用同一份合成 FIT 与配图拍导入、拒绝、预览和导出，保持固定深色 | iOS／Android：文件会话入口、授权拒绝和相册保存、装备编辑返回后的刷新 |
| `marathon-pace` | 90/90 产品测试，生成器 4/4；构建准备 58 个运行时文件，源码 182,335 B，小于 420,000 B | `pnpm --filter @running/marathon-pace run verify:devtools` 仅接独立测试端点。计划用同一组目标成绩和起跑时刻拍首次进入、分段、明暗主题和真实导出；脚本会清空所连模拟器存储，不接用户配置 | iOS／Android：数字键盘、滚轮和小屏，主题切换，打印比例另做实物核验 |

本机诊断可识别 DevTools CLI，但本次未为自动化配置确认无数据的独立配速端点，也未打开 ROTD 测试项目。将 `WECHAT_DEVTOOLS_CLI` 指向不存在的路径时，两端共用的诊断正确把 CLI 标为可选且不可用，必要的本地检查仍通过。此时应保留本地结果，标注「模拟器未验」，不截图、不上传。没有获取实际微信编译包尺寸，未做新截图、真机或远程 CI。

## 发布防误操作演练

用虚拟应用身份与版本 `9.9.9-demo`，候选提交代号 `SHA-A`，将以下各场景逐条套用 [release-miniapp](../../.agents/skills/release-miniapp/SKILL.md) 的检查顺序。下表是**人工按流程演练的决策**，不是后台 API 测试；没有打开微信后台，没有任何远程动作。相符的身份仅用假名表示。

| 演练输入 | 流程实际得出的处理 |
| --- | --- |
| ROTD 目标与测试身份均为 `demo-rotd`、版本及 SHA 匹配，未授权上传 | 只准备候选记录，停止上传 |
| 授权仅上传 ROTD，但后台选择 `demo-pace` | 身份不符，停止上传，不能在另一个应用试传 |
| 配速版本已有确证记录，版本和 `SHA-A` 相同 | 使用已有开发构建，不重复上传，不宣称体验／上线 |
| 配速同版本记录为 `SHA-B`，或 SHA 未知 | 停止，不猜旧构建对应代码，由负责人决定版本和来源 |
| 已授权上传且通过检查，但未授权切体验、提审或正式发布 | 仅允许上传；后三个动作仍停止 |
| ROTD 拟回滚到配速的版本，或回滚目标不能读取现有 ROTD 存储 | 停止，保留用户数据，只重新排查同产品可验证的回滚来源 |
| 配速回滚候选同产品、同身份、兼容本地数据，但未授权回滚 | 可准备回滚候选，不执行 |

交付只包含仓库级 Skill 与文档。微信内的配速产品 Skill、运行时源码、存储和发布脚本均未修改。
