# 仓库根工程切换与旧工程清理

按用户本轮明确要求执行整体迁移，覆盖此前“先保留旧工程、验收后再切入口”的安排。当前直接导入仓库根目录，project.config.json 指向 miniprogram/，AppID 不变。WXML/WXSS/JavaScript/JSON 的 9 个源码文件迁移前后 SHA-256 完全一致，计算及布局未改变。

已删除 native-wechat/ 外层目录、整个 nsgo-wechat/（含其源码、证据、依赖及产物）、旧 Taro 的 src/config/types/示例云函数、package.json/pnpm 锁文件、Babel/ESLint/TypeScript/其他平台配置，以及根 node_modules/dist/.swc。没有移除本机其他位置的工具或缓存。

原来未跟踪的根 README 已按原字节归档到 docs/archive/taro-README-2026-12-04.md，SHA-256 为 670833e9066d335334fa874f6ae5768abfbabe71116c13bda7624716b26f08cc；根 README 重写为唯一原生入口的运行方式。此前原生证据原样移至 docs/evidence/2026-12-04/step-*，历史记录中的旧路径不改写。旧工程源码保留在 Git 历史，不在当前工作树保留副本。

验证均从仓库根运行：

- `node --test tests/*.test.cjs`：退出码 0，9/9 通过，Node v26.13.0，输出 tests.log。
- `python3 scripts/check-package.py`：退出码 0，source-inventory.json；9 个交付源文件 11,143 B，只是源码清单，不是微信编译/服务端包体。
- 结构/哈希检查：structure-check.json，根 miniprogramRoot 正确、原生文件哈希不变、旧目录和依赖配置不存在、原 README 完整保存。
- `/Applications/wechatwebdevtools.app/Contents/MacOS/cli auto --project "$PWD" --auto-port 9422 --trust-project`：退出码 0，compile.log；本次打开的是仓库根工程。
- `NODE_PATH="$PWD/automation/node_modules" node scripts/simulator-smoke.cjs docs/evidence/2026-12-04/root-migration`：退出码 0，smoke.log/results.json，覆盖默认值、10 公里联动、12.345 输入回读/即时重算、目标/开始时间、事件级确认/取消、错误清结果及滚动末行。SDK 无 Page 数据注入或 wx mock。
- 工具 2.02.2611301，实际基础库 3.18.2，devtools 模拟器 iPhone 12/13 (Pro)，390×753；不是手机。实际滚动 1581，末行 42.195 / 04:13:10 / 12:13:10。四张 PNG 为根工程本次重新运行截图。

根入口切换、文档和清理已有实际代码/命令证据；这不等于最终手机验收。手动输入、真实 picker 弹起/重开、软键盘、320 宽、实际代码包和 iPhone/Android 前后台恢复仍缺证据，不补勾完成。下一步入口 docs/acceptance.md；手机传包仍需明确授权。未推送、未上传包/附件、未发布。
