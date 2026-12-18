# 跑步小程序产品矩阵

一个工作区，两个独立微信小程序。安装、检查和设计变量共用工程；AppID、本地记录、体验版与发布独立。

| 产品 | 用途 | 开发入口 | 单应用检查 |
| --- | --- | --- | --- |
| [ROTD](apps/running-of-the-day) | 从跑步记录和装备生成分享图，支持本地 FIT | `apps/running-of-the-day` | `pnpm check:rotd` |
| [马拉松配速计算器](apps/marathon-pace) | 计算配速、分段、训练和打印手环 | `apps/marathon-pace` | `pnpm check:pace` |

产品负责人：halil-pan。新增产品先明确独立身份、数据边界和发布责任。

## 开发导航

开始修改前先读 [AGENTS.md](AGENTS.md)，再按[文档导航](docs/index.md)选择当前规则与应用入口。

## 启动和检查

Node 版本读取 [.node-version](.node-version)，pnpm 的精确版本读取根 `package.json` 的 `packageManager`。配速包体检查需要 Python 3；CI 固定为 3.12.16。

```sh
pnpm install --frozen-lockfile
pnpm check:generated
pnpm check
pnpm build
```

`pnpm generate` 同步共享设计变量，`pnpm dev` 启动本地生成监听。微信开发者工具分别打开表里的两个目录，使用自己的本机 AppID 配置。根 `build` 准备各应用的 `dist/native-wechat`，不编译微信包、不上传、不发布。

[架构](docs/architecture.md) · [设计规范](docs/design-system.md) · [产品原则](docs/product-principles.md) · [新增应用](docs/new-app.md) · [发布与回滚](docs/release.md) · [迁移索引](docs/migration-map.md) · [历史事项](docs/archive/)

[MIT](LICENSE)。两个产品各自的许可与版权保留在原目录；字体、图标、商标等资源仍以其原许可和说明为准。
