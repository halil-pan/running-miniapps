# 第 1 步：隔离原生工程与官方控件检查

- `native-wechat/project.config.json` 指向独立 `miniprogram/`，沿用原 AppID，不修改根工程或 `dist/`。
- 官方 App/Page、输入框、单列/时分秒三列 picker；43 行滚动表明确为固定样例，尚未接入计算模块。
- `cli auto --project "$PWD/native-wechat" --auto-port 9422 --trust-project` 退出码 0，返回自动化端口 9422；直接编译后页面为 `pages/index/index`，能够读取页面状态及截图。
- `NODE_PATH="$PWD/native-wechat/automation/node_modules" node native-wechat/scripts/simulator-smoke.cjs native-wechat/evidence/2026-12-04/step-1` 退出码 0，实际初次运行使用已安装的同版官方 SDK（位于旧实验 automation/node_modules）；新工程单独锁定同版 SDK 便于后续复现。
- 工具 `2.02.2611301`，实际基础库 `3.18.2`，模拟器型号名 iPhone 12/13 (Pro)，平台 devtools，390×753，不是真机。
- SDK 小数输入 12.345，500 ms 后组件值与页面状态一致；目标 01:23:45、开始 23:59:58 事件确认；目标草稿 09:23:45 取消后恢复 01:23:45。事件级证据，不作为手动 picker 验收。
- 实际页面滚动 `scrollTop=1599`，底部 42.195 可见；页面宽 390，没有横向溢出。home/inputs/last-row.png 已保存。
- `source-inventory.json` 是 miniprogram 内源文件字节及 SHA-256；不含测试、截图及开发依赖，不是微信编译包体或服务端包体。
- 原生应用启动尝试退出，随后官方 CLI 可以运行并截图，但 `orca computer list-windows --app com.github.Electron --json` 返回 windows=[]。没有可操作窗口，尚无手动键盘、真实选择器弹起确认/取消/重开、软键盘证据。未使用恢复前台或改工具安装绕过。
- 第 1 步保持未勾选；可先继续不依赖该手动操作/设备的计算与页面接入。手机、前后台恢复、正式代码包均未验证。未推送、未传包/附件、未发布。
