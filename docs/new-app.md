# 接入微信小程序

开发 Agent 从 [new-app Skill](../.agents/skills/new-app/SKILL.md) 进入。此处只记录接入流程；[仓库架构](architecture.md)、[设计规范](design-system.md)、[产品原则](product-principles.md)和[发布与回滚](release.md)各自是对应领域的权威来源。

## 先定产品决策

- [ ] 记录产品用途、负责人和独立运行边界。选唯一 kebab-case 目录名、独立微信身份、发布标签前缀和体验人员；真实 AppID、本机配置不提交。
- [ ] 明确数据范围、缓存和存储命名空间。列出设备权限、域名、数据留存/删除、拒绝权限时的行为；不从既有应用继承用户数据，不借用 AppID 或运行时依赖。
- [ ] 决定是否消费共享设计变量、用何种主题、允许哪些产品覆盖；说明理由和验证方式。按[布局与信息层级](design-system.md#布局与信息层级)审查页面，按设计规范核对字号、单位、图标、对比度、错误态、触控、键盘和安全区域。
- [ ] 首次引入交互时按[共享动效](design-system.md#共享动效)记录选型和降级，在本应用验收清单加入连续操作及减动用例。
- [ ] 定应用自己的**源码预算**和微信实际编译包目标，分别验收；约定首发回滚到哪个已验证提交或版本，确认 AppID 相同、旧版本与本地存储兼容。不能预设回滚会清空数据或影响另一应用。

## 工程步骤

先运行 `pnpm new:app <slug> --dry-run` 查看文件清单；确认后用 `pnpm new:app <slug> --write`。模板是可运行的空白项目，默认固定深色并消费共享 Token，无真实身份、数据或产品能力。不安装依赖、不更新锁文件、不生成 WXSS、不上传。失败只清理本次目录。其他主题或不消费设计源时，按下列步骤修改模板默认值。

1. 从已确认的 Git 基线建立隔离工作区。正式接入把独立项目放到 `apps/<slug>/`；演练只在临时副本模拟，不能留下占位产品。
2. 准备 `AGENTS.md`、应用说明、原生 `miniprogram/`（入口和页面）、公开 `project.config.json`。公开模板使用 `touristappid`、`compileType: miniprogram`、`miniprogramRoot: miniprogram/`。私有配置及调试数据不进 Git 或构建包。
3. 在应用 `package.json` 声明 `name: @running/<slug>`、`private: true`、`runningApp.kind: wechat`、`label`、`capabilities` 和独立 `storageNamespace`。按产品选择 `designThemes: []`、`["dark"]` 或 `["light","dark"]`；只在确实需要时声明两项设计 `workspace:*` 开发依赖，运行时从应用内部导入本地生成物。其他直接依赖按应用声明；不要从同级工程引用。用 `python` 标注额外的 Python 检查前提。
4. 提供 `lint`、`typecheck`、`test`、`check:package`、`check`、`build`；设计消费者另提供 `generate`、`check:generated`、`dev`。复用[原生工程脚本](../scripts/native-project.mjs)处理边界和本地构建，用 `runningApp.sourceBudgetBytes` 设置独立的正整数字节上限，或保留产品已有的独立预算检查。独立构建只打包自己的运行时文件与公开项目配置。同步[命令参考](commands.md)中的说明。
5. 经审核确认依赖变化后，用 `pnpm install --lockfile-only` 更新根锁文件；在新的干净副本验证 `pnpm install --frozen-lockfile`。不要增加重复注册清单。
6. 从根用 `pnpm apps`、`pnpm check:repo` 确认实际被发现；设计消费者先运行 `pnpm check:generated <slug>`，确认初次缺失或漂移失败且不写，再运行 `pnpm generate <slug>`。重复生成应无字节差异。验证缺少必要配置或脚本时非零退出，在可丢弃副本中演练。
7. 执行 `pnpm check <slug>`、`pnpm build <slug>`，确认没有写到其他应用，再执行 `pnpm check`、`pnpm build`。检查冷、暖缓存与适用输入变化；记录两边产物和 Git 差异，保证旧产品源码和行为无意外改动。

## 上线前验收计划

用合成数据在开发者工具记录编译、实际包大小和功能证据。至少安排一台 iOS 与一台 Android 真机：冷启动与后台恢复、小屏和实际触控、适用明暗主题、键盘、授权同意/拒绝、存储隔离和适用的分享或导出。记录设备、系统、基础库和结果；没有真机时标待验。分别锁定授权、目标 AppID、发布提交和回滚基线；按发布流程执行本产品的体验、提审和发布，不触发其他产品。

接入演练记录应注明命令、退出码与产物范围，微信发布另行验收。
