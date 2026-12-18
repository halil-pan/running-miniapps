# 工程架构

- `apps/running-of-the-day`：微信小程序、TypeScript 和本地 FIT。其照片与运动数据不跨应用共享。
- `apps/marathon-pace`：微信小程序、CommonJS、Python 包体审计；保留独立的 AI 小程序分包和全国／国际语言。
- `packages/design-tokens`：经两个产品确认相同的语义值与产品主题覆盖。不是 UI 组件库。
- `tooling/`：设计源生成工具。运行时小程序只读各自的 `miniprogram/` 及其中生成物，不解析 `workspace:*` 依赖。微信开发者工具的项目路径不是 monorepo 根目录。

各应用单独声明依赖，安装只追踪根锁文件。生成、校验和实际微信编译是三个不同阶段；Turbo 只缓存确定性工作。默认不启用远程缓存。不要用缓存或重新生成覆盖未经校验的漂移。

以后真的有第二个消费者，再验证运动单位、四舍五入、数据边界和双端契约；首期不拆出计算库、不建占位服务。新增服务时 API 和后台分别放 `apps/api`、`apps/admin`，接口类型有消费者时放 `packages/contracts`。禁止默认跨产品关联用户；服务端才持有上游令牌，授权、撤销、留存与删除要按可信应用身份隔离。

## 发现应用

工作区以 pnpm 的 `apps/*` 规则包含直接子目录；工程命令通过
[应用发现模块](../scripts/apps.mjs)读取各应用 `package.json` 中的 `runningApp`。
包名是 `@running/<slug>`，不得另维护一份应用名单。
`kind` 区分 `wechat`、`api` 和 `admin`；后两类只声明身份，不被微信工作流构建或发布。
`label` 与 `capabilities` 用于展示；微信产品还声明独立 `storageNamespace`，
`python` 记录额外的检查依赖。切勿为同步元数据修改既有存储键。

`designThemes` 为 `["dark"]`（固定深色）、`["light","dark"]`（跟随主题）或
`[]`（不消费共享设计源）。前两种在各自工程内使用生成物，第三种无需生成文件，
也不从同级应用借用样式。声明随应用包清单进入生成任务缓存输入。
