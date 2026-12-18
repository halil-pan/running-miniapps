# 午夜跑步界面 · Midnight Athletic

对应 [Issue #20](https://github.com/halil-pan/running-of-the-day/issues/20)。本次只更新五页微信界面和组件。跑步/装备数据、FIT 解析、本机存储、画布渲染、品牌素材和导出权限不变。

- 首页：避让微信胶囊的 ROTD 字标和日期选择；按是否有跑步和真实轨迹显示对应状态。无轨迹没有路线占位。FIT 帮助底部面板可关闭，也能进入原微信聊天导入流程。
- 跑步记录：单一日期入口，距离和分秒行，自动配速与可折叠选填项。FIT 解析结果独立呈现，未确认或取消都不写入。轨迹形状只读取既有归一化点；首页和确认页展示用的投影不会传给导出画布。
- 装备：选择页可显示本次距离、时长和配速，管理及编辑表单均不含成绩。列表保留顺序、移出、归档、恢复、删除和品牌回退。
- 分享卡：保留稳定的 3:4 完整图像、编辑记录、可滚动选项区及不可导出旧图的原有状态。荧光黄仅用于界面，不进入海报。

日间版跟随微信外观，不增加单独开关或偏好存储。[#22](https://github.com/halil-pan/running-miniapps/issues/22) 用 `app.json` 和 `theme.json` 适配原生窗口，WXSS 按 `prefers-color-scheme` 自动着色。日间采用冷灰纸、深蓝文字和运动蓝主操作；夜间维持原色。路线上起点为空心、终点为实心，不只靠颜色区分。海报编辑器的按钮和提示随主题，导出的画布不随主题。

应用专用色值集中在 `miniprogram/app.wxss`。运动数字采用原生系统窄体粗斜回退，不附带字体文件或加载远程字体。等高线与跑鞋线稿为本地装饰 SVG，只有界面使用。模板和 Canvas 图片不变。

## 验证方式

执行 `pnpm check:rotd` 和 `pnpm --filter @running/running-of-the-day verify:devtools`。改版前后使用同一有效 FIT 前台解析、相同设备和字体、背景及装备，比较默认、配图、无轨迹与角位/署名组合的 1080×1440 PNG。实际读屏、软键盘、系统相册和分享需要分别用 iOS 与 Android 真机验证，不能用模拟回调代替。

验收脚本使用临时工程副本与每次唯一的本地存储及配图目录，防止中断后测试图片进入日常调试记录。未指定 AppID 时，可通过 `ROTD_DEVTOOLS_CONFIG=/路径/project.config.json pnpm --filter @running/running-of-the-day verify:devtools` 使用已有本机调试配置；不要提交含 AppID 的配置副本。
