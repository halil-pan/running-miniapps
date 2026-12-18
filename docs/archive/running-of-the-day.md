# running-of-the-day 历史记录

快照状态以合并前采集结果为准。标题是历史主题，可在本文件搜索，不表示当前产品状态。时间为 UTC；评论数含自动评论，不含补丁行内审查。重点记录在表下，可脱离旧 URL 阅读。

| 旧编号 | 标题 / 历史主题 | 快照状态 | 公开作者 | 创建时间（UTC） | 评论 |
| --- | --- | --- | --- | --- | ---: |
| Issue [#1](https://github.com/halil-pan/running-of-the-day/issues/1) | 初始化微信小程序工程（最新官方技术栈） | 原记录关闭 | `halil-pan` | 2026-12-09T02:59:43Z | 2 |
| Issue [#2](https://github.com/halil-pan/running-of-the-day/issues/2) | 设计初版产品原型 | 原记录关闭 | `halil-pan` | 2026-12-09T02:59:50Z | 2 |
| Issue [#3](https://github.com/halil-pan/running-of-the-day/issues/3) | 真机验收与发布准备（AppID / 隐私 / 字体） | 原记录关闭 | `halil-pan` | 2026-12-09T06:28:57Z | 1 |
| Issue [#4](https://github.com/halil-pan/running-of-the-day/issues/4) | 装备独立管理页与品牌 Logo 库（跑鞋 / 上衣 / 裤子 / 帽子） | 原记录关闭 | `halil-pan` | 2026-12-09T13:08:16Z | 0 |
| Issue [#5](https://github.com/halil-pan/running-of-the-day/issues/5) | 分享图支持上传相册图片与现拍照片 | 原记录关闭 | `halil-pan` | 2026-12-09T13:08:25Z | 1 |
| Issue [#6](https://github.com/halil-pan/running-of-the-day/issues/6) | 支持导入 FIT 运动数据文件，自动填充距离与轨迹 | 原记录关闭 | `halil-pan` | 2026-12-09T13:08:33Z | 1 |
| Issue [#15](https://github.com/halil-pan/running-of-the-day/issues/15) | 首版整体 UX 升级：导入跑步数据、选填装备、生成分享卡 | 原记录关闭 | `halil-pan` | 2026-12-16T08:35:46Z | 0 |
| Issue [#16](https://github.com/halil-pan/running-of-the-day/issues/16) | 装备库优化：修复类型选择样式并完善品牌 Logo | 原记录关闭 | `halil-pan` | 2026-12-17T03:03:53Z | 1 |
| Issue [#17](https://github.com/halil-pan/running-of-the-day/issues/17) | 优化跑步分享卡编辑与导出、数据录入及装备交互，补齐品牌与真机核验 | 原记录关闭 | `halil-pan` | 2026-12-17T08:58:36Z | 0 |
| Issue [#18](https://github.com/halil-pan/running-of-the-day/issues/18) | 统一小程序折叠、跳转与选中图标，优化首页、装备和分享卡按钮布局及底部留白 | 原记录关闭 | `halil-pan` | 2026-12-17T09:27:05Z | 0 |
| Issue [#19](#issue-19) | 连接高驰并导入跑步记录｜官方 COROS MCP 授权、按需读取与海报生成方案 | 原记录关闭 | `halil-pan` | 2026-12-17T16:21:14Z | 0 |
| Issue [#20](#issue-20) | ROTD 全小程序 UI/UX 升级｜方案 A 夜跑轨迹，统一 5 页与编辑器，保持分享卡成图不变 | 原记录开放 | `halil-pan` | 2026-12-18T02:01:00Z | 0 |
| PR [#7](https://github.com/halil-pan/running-of-the-day/pull/7) | docs: 发布准备材料（隐私指引 / 真机验收 / 提审） | 已合并 | `halil-pan` | 2026-12-09T14:56:29Z | 1 |
| PR [#8](#pull-8) | POC: FIT 导入可行性 | 草稿，未合并 | `halil-pan` | 2026-12-09T15:06:30Z | 1 |
| PR [#9](https://github.com/halil-pan/running-of-the-day/pull/9) | chore: 版本号升到 1.0.0 | 已合并 | `halil-pan` | 2026-12-09T15:10:44Z | 1 |
| PR [#10](https://github.com/halil-pan/running-of-the-day/pull/10) | feat: 装备独立管理页与品牌 Logo 库 (#4) | 已合并 | `halil-pan` | 2026-12-09T15:20:44Z | 2 |
| PR [#11](https://github.com/halil-pan/running-of-the-day/pull/11) | fix: 保存相册前显式前置隐私授权并修正错误判定顺序 | 已合并 | `halil-pan` | 2026-12-09T15:28:22Z | 1 |
| PR [#12](https://github.com/halil-pan/running-of-the-day/pull/12) | docs: 品牌名统一为 ROTD | 已合并 | `halil-pan` | 2026-12-09T15:29:00Z | 1 |
| PR [#13](https://github.com/halil-pan/running-of-the-day/pull/13) | feat: 海报配图槽位与 FIT 轨迹导入 | 已合并 | `halil-pan` | 2026-12-09T17:27:03Z | 1 |
| PR [#14](https://github.com/halil-pan/running-of-the-day/pull/14) | fix: 修正 verify 基线日期年份 | 已合并 | `halil-pan` | 2026-12-09T17:54:11Z | 1 |

<a id="issue-19"></a>

## Issue #19：连接高驰并导入跑步记录｜官方 COROS MCP 授权、按需读取与海报生成方案

**结论：已关闭，不再推进；未验证成功，不能当成已接入。**

- 原计划 P0 仅验证白名单用户在同一部手机上从个人主体微信小程序发起授权，经高驰官方页面同意后返回，再以原微信用户身份读到一条已知的跑步记录，并验证重开与实际续期。
- 测试需区分入口、登录、回调、配对、试读和撤销。只有入口有规则依据且真机完整通过，才进入完整开发；电脑配对不能替代真机证据。
- 当时的 P0 与正式版隔离，不保存运动数据，不启用后台轮询或推送。原 Issue 只记录方案，没有开通云资源、注册客户端或部署。归档不重启此需求。

[原记录](https://github.com/halil-pan/running-of-the-day/issues/19)

<a id="issue-20"></a>

## Issue #20：ROTD 全小程序 UI/UX 升级｜方案 A 夜跑轨迹，统一 5 页与编辑器，保持分享卡成图不变

**归档范围：A · 夜跑轨迹（Midnight Athletic），统一五页和编辑器。以下记录的是原 Issue 要求，不代表验收结论。**

- 首页突出当日成绩，保留空态、已有记录、手填和 FIT 说明入口；录入保留手填、FIT 解析确认、应用及更多信息路径。
- 本次装备、装备库和新增/品牌选择遵循统一交互，分享卡编辑器统一布局、照片、数据、装备四面板；保留现有导航与适配。
- 视觉以午夜深蓝、荧光黄、轻等高线为主。允许调整 UI 呈现，不更改实际分享卡 Canvas 输出或业务计算。保留历史数据、隐私授权、文件限制；不加入新模板、日历、云同步或 COROS。
- [四张概念图的离线备份索引](attachments.md#running-of-the-day-20)。概念稿只作视觉参考，不作为生产素材。

[原记录](https://github.com/halil-pan/running-of-the-day/issues/20)

<a id="pull-8"></a>

## PR #8：POC: FIT 导入可行性

**迁移时为未合并草稿。** 后续收拢工作树时已将[研究原文](../../apps/running-of-the-day/docs/poc/fit-import.md)纳入本地 main，供历史查阅。

- 为 FIT 导入做文档型概念验证，关联旧 Issue #6；只新增 `docs/poc/fit-import.md`，没有改产品或海报画布。
- 当时验证记录：Garmin decoder 在模拟器可用，但开发者工具的 npm 构建不接受部分语法，预打包后可解析；真机的编码 API 与选文件过滤未证实。
- 当时的结论是首版自研最小读取器，仅在 Node 中将 Garmin decoder 作对照；同时记录了包体、代理性能及轨迹简化实验。属于历史环境结果，不代表当前端运行。
- 原讨论只有一条 StackBlitz 自动预览评论，不在此重复第三方嵌入。原 PR diff 和单独重建 patch 位于私有备份。

[原记录](https://github.com/halil-pan/running-of-the-day/pull/8)
