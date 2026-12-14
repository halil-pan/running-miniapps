# 开发与验证

工程结构、本地检查、模拟器自动化和汇总验证配置。产品定位与快速开始见 [README](../README.md)，计算与交互规则见 [功能与计算规则](features.md)。

## 打开工程

在微信开发者工具中导入**本仓库根目录**（包含 `project.config.json` 的目录），直接点击“编译”。配置中的 `miniprogramRoot` 为 `miniprogram/`，AppID 沿用 `wx6c64a5c2999ff1c9`，基础库配置 `3.18.2`；实际运行版本以证据为准。

不需要安装业务依赖，也不需要运行构建或监听命令。直接修改 `miniprogram/` 下的原生文件。`project.private.config.json` 为工具个人设置，已忽略，不提交。

```text
project.config.json       微信开发者工具根工程配置
miniprogram/              唯一交付源码目录
  app.js / app.json / app.wxss
  i18n/                  简体中文、英语词条与语言偏好
  pages/index/            配速计算首页
  pages/forecast/         VDOT 成绩估算页
  pages/training/         基于本机基准成绩的训练配速页
  pages/workouts/         单次训练示例
  utils/pace.js           纯 JavaScript 计算模块
  utils/forecast.js       纯 JavaScript 成绩估算模块
  utils/storage.js        本机计划缓存、收藏与基准成绩
  utils/pace-card.js      配速图片排版与绘制
scripts/                  本地检查和模拟器脚本
tests/                   Node 内置计算、缓存与出图测试
automation/              可选的微信官方自动化 SDK（仅开发机使用）
assets/logo/              小程序图标（1024 / 512 / 144 PNG 与 SVG 源文件），不打包进小程序
assets/badges/            README 的 Halio 署名徽章（light / dark）
docs/                     计划、待验收清单、运行证据和历史文档
```

## 计算测试

在仓库根目录执行：

```sh
node --test tests/
python3 scripts/check-package.py --max-bytes 420000
```

测试只需 Node，不需要 npm 安装；计算模块是小程序与 Node 共用的 CommonJS 源码。Python 脚本统计 `miniprogram/` 源文件的字节和 SHA-256，**不是微信编译包体或服务端包体**；加上 `--max-bytes 420000` 会在源文件总量超出该值时以非零码退出。

420000 是仓库自定的软预算，不是微信的包体限制（微信单包上限 2MB）。当前 main 约 411850 字节，离 420000 还有余量；预算用完时应当拆包或精简功能，而不是删注释和文案省字节。

## 汇总验证的检查配置

`scripts/hl-converge-checks.json` 是 hl-converge 汇总验证使用的检查清单。`unit-tests` 运行整个 `tests/` 目录，`source-inventory` 检查 420000 字节的源文件上限。清单还包含开发者工具编译、模拟器交互、窄屏布局和暗色可读性四项人工确认。

```sh
node <hl-converge-integrate 目录>/scripts/hl-converge.mjs config set checks scripts/hl-converge-checks.json
node <hl-converge-integrate 目录>/scripts/hl-converge.mjs config set default-target main
```

## 可选模拟器自动化

只在需要自动化时安装微信官方 `miniprogram-automator@0.13.0`。依赖放在 `automation/`，不会打包进小程序。

```sh
npm ci --prefix automation --ignore-scripts --no-audit --no-fund
/Applications/wechatwebdevtools.app/Contents/MacOS/cli auto --project "$PWD" --auto-port 9422 --trust-project
NODE_PATH="$PWD/automation/node_modules" node scripts/simulator-smoke.cjs
```

截图和结果默认写到忽略目录 `.local/smoke/`；也可传入输出目录。`WECHAT_WS` 可指定其他本地自动化端口。脚本不注入 Page 数据、计算结果或 wx mock。SDK 输入及组件事件检查不替代手动键盘、真实选择器弹起或手机验收。
