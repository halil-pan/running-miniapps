# 第 3 步：真实页面接入与模拟器验证

- Page 的距离、原始自定义文本、目标/开始时间统一经过 updateCalculation，调用同源 utils/pace；配速和每行是真实结果，无固定样例。时分秒草稿与已提交值分开，取消回滚。
- 官方 WXML / WXSS / JavaScript 基础布局：距离 → 目标时间 → 开始时间 → 配速 → 三列表格。无第三方页面组件或构建链。非法输入清空旧结果，保留原始自定义字符串。
- `cli auto --project "$PWD/native-wechat" --auto-port 9422 --trust-project` 退出码 0；原始输出 compile.log。工具 2.02.2611301，实际基础库 3.18.2。
- `NODE_PATH="$PWD/native-wechat/automation/node_modules" node native-wechat/scripts/simulator-smoke.cjs native-wechat/evidence/2026-12-04/step-3` 退出码 0；results.json / smoke.log 记录实际 SDK 输入、组件事件、页面状态与渲染文本，未用 Page.setData/callMethod 或 wx mock 注入结果。
- 检查了初始全马、10 公里换算、12.345 持久回读和即时重算、01:23:45 / 23:59:58 => 06:47 和次日 01:23:43；取消时间草稿恢复；空值、12.、零距离/目标不显示旧表格。
- 实际滚动到底 scrollTop=1581，末行显示 42.195 / 04:13:10 / 12:13:10；页面宽 390，无横向溢出，未测 320 宽。四张截图 home/inputs/invalid/last-row.png 已逐张查看，基础排版及真实输出符合预期。
- 初次自动化对复合选择器的取值失败（读到整行而非末行单元格），改为 SDK 简单类名列表后取末项，再检查真实文本；没有改应用来绕过断言。最终结果通过。
- `python3 native-wechat/scripts/check-package.py` 退出码 0，miniprogram 内 9 个源文件总计 11,143 B；source-inventory.json 包含 SHA-256。只是源码统计，不是微信打包尺寸；未上传、没有服务端包体证据。
- `node --test native-wechat/tests/*.test.cjs` 再次退出码 0，9/9 通过。原 Taro/NSGo/根 README/锁文件保留。
- 第 3 步实现与 SDK 检查已完成，但与第 1 步共用的真实 picker、手动键盘及窄屏检查仍缺证据，父步骤保持未勾选。开发工具无可操作窗口，GUI 重启仍退出；未修改工具安装或强制切前台。手机、软键盘、前后台恢复和原生打包尺寸未验收。
- 下一步从 native-wechat/ACCEPTANCE.md 补手动控件、窄屏和本地代码包分析，再在明确允许传包的条件下补 iPhone / Android。验收前不切默认入口、不删旧依赖，不推送、不上传、不发布。
