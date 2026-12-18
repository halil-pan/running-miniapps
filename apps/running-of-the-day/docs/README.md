# 文档

记录当天跑了多少、穿了什么，生成一张可以直接发出去的跑步日报图。产品入口见 [README](../README.md)。

## 使用

- 首页可从微信会话导入 FIT，也可手动录入日期、距离、时长，配速自动计算。体感和摄氏温度选填。
- 分享卡最多展示六件装备，按选择顺序排列。可就地新增、跳过或调序。装备库支持鞋、上衣、裤子、手表、帽子、眼镜、袜子和其他。
- 分享卡的距离与轨迹、装备可独立选择四角位置。装备类型图标和产品名称可开关，品牌可显示 Logo、文字或隐藏。
- 夜跑分享卡为 1080 × 1440 PNG，可选照片、选择要展示的数据。预览显示实际生成的 PNG，保存和分享均使用该文件。分享菜单不可用时，可保存到相册再发送。
- 数据保存在本机。首页日期菜单可以打开历史记录。配图按 [本地照片策略](features/photo-storage.md) 保留。

用微信开发者工具导入 `apps/running-of-the-day`。基础库为 3.18.2，TypeScript 由开发者工具编译。可用 AppID 写到已忽略的 `project.private.config.json`。首次启动进入空态，已保存的示例仍可从首页清空。

本地验证和待完成的真机项目见 [#15 验收记录](release/issue-15-validation.md)。

## 开发

```sh
pnpm install --frozen-lockfile
pnpm check:rotd             # typecheck + ESLint + Prettier + 装备迁移测试
pnpm --filter @running/running-of-the-day test                  # 单测：装备库迁移 + FIT reader + 失败分类（node:test）
pnpm --filter @running/running-of-the-day verify:devtools   # 启动开发者工具自动化，逐页截图并验证导出
```

`verify:devtools` 需要本机已登录微信开发者工具、配置了可用 AppID，并在「设置 → 安全设置」里开启 CLI/HTTP 调用。

透明单色品牌 PNG 的规格和来源见 [品牌素材说明](../miniprogram/assets/brands/LICENSE.md)。

## 边界

- 首版使用本地记录与 FIT 文件，不接入账号、云同步、地图、自动天气、手表直连或装备统计。
- 设备清除小程序数据后，本地记录会清除。

## 索引

| 文件                                                                                             | 内容                                          |
| ------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| [prototype/design-spec.md](prototype/design-spec.md)                                             | 早期原型的流程、模板与存储结构                |
| [prototype/overview.png](prototype/overview.png)                                                 | 原型总览图                                    |
| [prototype/screenshots/](prototype/screenshots/)                                                 | 页面截图与导出图                              |
| [features/photo-storage.md](features/photo-storage.md)                                           | 配图槽位、本地存图与容量清理策略              |
| [features/fit-import.md](features/fit-import.md)                                                 | FIT 最小 reader、轨迹抽稀与导入链路           |
| [decisions/0001-wechat-miniprogram-stack.md](decisions/0001-wechat-miniprogram-stack.md)         | 技术选型记录                                  |
| [decisions/0002-mvp-scope-and-export.md](decisions/0002-mvp-scope-and-export.md)                 | MVP 范围与导出实现                            |
| [decisions/0003-gear-library-and-brand-logos.md](decisions/0003-gear-library-and-brand-logos.md) | 装备库拆分、归档语义与品牌 Logo 库            |
| [release/privacy-guide.md](release/privacy-guide.md)                                             | 《隐私保护指引》填写草稿                      |
| [release/privacy-authorize.md](release/privacy-authorize.md)                                     | 是否显式前置调用 `wx.requirePrivacyAuthorize` |
| [release/device-checklist.md](release/device-checklist.md)                                       | 拿到 AppID 后的真机验收清单                   |
| [release/submission.md](release/submission.md)                                                   | 提审材料清单（截图 / 文案 / 类目 / 驳回点）   |
