# 马拉松配速计算器

基于 Taro 4.0.10、Vue 3 和 Vite 的微信小程序。

## 本机开发环境

2026-12-04 已在 Apple Silicon Mac 上安装并验证：

- Node.js 22.23.5、pnpm 8.15.9，独立安装在 `~/.local/share/marathon-miniapp/node-v22.23.5-darwin-arm64/`，不修改全局 Node 或 shell 配置。
- 微信开发者工具 Stable 2.02.2609250，安装在 `/Applications/wechatwebdevtools.app`。
- 依赖按照现有 `pnpm-lock.yaml` 安装，保持锁文件版本不变。

## 启动

在本工程目录运行：

```sh
export PATH="$HOME/.local/share/marathon-miniapp/node-v22.23.5-darwin-arm64/bin:$PATH"
pnpm dev:weapp
```

该命令持续监听源码，将微信小程序编译到 `dist/`。保持终端运行，按 `Ctrl+C` 停止。

打开微信开发者工具，导入**本工程根目录**（包含 `project.config.json` 的目录），后端服务选择“不使用云服务”。工具根据 `miniprogramRoot: "dist/"` 读取编译产物；不要直接导入 `src/` 或 `dist/`。项目已保留原有 AppID。

如需重新安装依赖或执行一次构建，在同一终端运行：

```sh
pnpm install --frozen-lockfile
pnpm build:weapp
```

## 验证范围

已通过微信小程序构建，并在微信开发者工具模拟器中确认首页显示、距离选择、目标时间和分段列表联动。尚未做手机真机验证或完整计算精度测试。

构建时有旧版 Browserslist 数据和 Sass API 弃用提示；开发者工具对工程指定的基础库 3.8.0 有灰度提示。这些提示未阻止此次编译和模拟器运行。
