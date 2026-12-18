# FIT 导入：自研最小 reader 与轨迹抽稀

- 状态：已实现（[#6](https://github.com/halil-pan/running-of-the-day/issues/6)）
- 关联：[POC：FIT 导入可行性（PR #8）](https://github.com/halil-pan/running-of-the-day/pull/8) · [design-spec](../prototype/design-spec.md) · [ADR 0001](../decisions/0001-wechat-miniprogram-stack.md) · [ADR 0002](../decisions/0002-mvp-scope-and-export.md)
- 代码：`services/fit-reader.ts`、`services/fit-import.ts`、`services/track.ts`、`pages/run-edit/`

## 1. 决策：自研最小 reader，不引入 `@garmin/fitsdk`

按 POC 结论（`docs/poc/fit-import.md`，在 PR #8 分支上）执行，没有把 fitsdk 作为运行时依赖：

| 项         | fitsdk（POC 实测）                                   | 本项目最小 reader（实测）                            |
| ---------- | ---------------------------------------------------- | ---------------------------------------------------- |
| 包体       | 预打包 + minify 后 **+431 KiB**（主包 505/2048 KiB） | **9.7 KiB**（esbuild bundle + minify，三个模块合计） |
| 15k 点解析 | 94 ms（Node 代理）                                   | **约 5 ms**（parse + summary + 抽稀，预热后中位）    |
| 40k 点解析 | 235–242 ms（Node 代理）                              | **13 ms**（预热后中位），冷启动 22 ms                |
| 峰值 RSS   | 219 MB                                               | 114 MB（含生成夹具的 40k 点数组）                    |
| 依赖策略   | 需要 vendored bundle，违背 ADR 0001 零运行时依赖     | 保持零依赖                                           |

fitsdk 只允许出现在 Node 侧的对照/样本生成里，不进入小程序包；「构建 npm」直接 import 这条路按 POC 结论是坏的（acorn 6.1.1 解析私有字段失败，产物静默损坏），文档里明确禁止。

## 2. reader 的能力边界

只解析首版需要的 message，其它 message 按定义里的 `size` 跳过：

| message    | 用途                                                              |
| ---------- | ----------------------------------------------------------------- |
| `file_id`  | 校验是运动文件、记录厂商（展示不依赖）                            |
| `record`   | 时间戳、经纬度（半圆→度）、距离、心率、步频、速度                 |
| `session`  | 距离、计时/总耗时、开始时间、平均心率、平均步频、卡路里、累计爬升 |
| `lap`      | 距离/耗时；单次活动的各圈都有爬升时可求和                         |
| `activity` | `local_timestamp`：还原开始时间的本地墙钟，兼作时区偏移           |

实现要点：

- 文件头 12/14 字节、`.FIT` 标识、header CRC 与文件 CRC（CRC-16 nibble 查表，与官方 SDK 一致；测试里用独立的位运算实现交叉验证）；
- definition message（含 developer field 定义）、normal header 与 **compressed timestamp header**、大小端、`scale`/`offset`；
- 字段缺失、未知 message、64-bit 字段、数组字段：**跳过该字段/该 message，不抛错**；
- 结构性错误才抛 `FitError`，带 `NOT_FIT` / `TRUNCATED` / `BAD_DEFINITION` / `BAD_CRC` 四种 code，页面直接展示中文提示。

## 3. 入口与交互

1. 首页「导入 FIT」进入数据编辑页，并打开微信会话文件选择器。
2. 校验文件扩展名和 5 MB 上限，在本地读文件、解析并生成轨迹形状。
3. 页面显示日期、距离、时长、配速、平均心率、累计爬升和轨迹状态。点「填入本次记录」将可用字段填入草稿，缺失的距离、时长和日期保留已有输入。
4. 确认表单并保存后按运动日期写入。原日期已存在记录时，导入替换前会提示确认。越界的距离或时长需要手动修正。
5. 每次解析结束后删除所选临时 FIT 文件。
6. 分享图「数据」里可勾选平均心率与累计爬升，默认不勾选；缺失不可选，真实 0 米可选。已导入的历史心率可直接使用；旧版本没有保存爬升，需要重新导入原 FIT。
7. 首页和导入区的「FIT 从哪来？」说明如何从运动 App 导出 FIT，再通过文件传输助手导入。

## 4. 轨迹：抽稀 + 抽象轨迹版式

- 只取 `record.position_lat / position_long`，先按等距圆柱投影到米，再等比投影到 **700 × 300** 像素空间（内边距 24），在像素空间跑 **Douglas-Peucker，ε = 1px**；
- 抽稀结果归一化成 0–1 的点列 + 包围盒宽高比（`TrackShape`），**原始经纬度不落盘**：只保留形状，画的时候按槽位等比缩放，不拉伸；
- 海报在照片上方的视觉区域左侧绘制轨迹，起点为空心圆，终点为实心圆。没有有效轨迹时省略该图层。预览和保存使用同一张 PNG。

POC 基准与本次实测：

| 数据                         | 原始点 |                    ε=1px 抽稀后 |
| ---------------------------- | -----: | ------------------------------: |
| POC：真实 42.195 km 路线     | 15,000 | 117（弯曲路线，点数与形状相关） |
| 本次测试夹具：平滑闭环       |  1,200 |                              46 |
| 本次单测：同一闭环加密到 15k | 15,000 |           46（断言区间 40–400） |

注：点数由「形状复杂度」而不是采样率决定，平滑闭环在 1.2k 和 15k 采样下都收敛到 46 点；POC 的 117 点来自真实的城市折线路线。阈值实际定义在像素空间，Canvas 尺寸变化时要按新投影重新抽稀，不要把某个点数写死。

## 5. 隐私

- 轨迹含精确位置：只在本地解析与绘制，不上传、不落云端、不写日志；
- 落盘的只有抽稀后的归一化形状（没有绝对经纬度）；解析完删除临时文件；
- 海报不标注数据来源（沿用 ADR 0002）；隐私指引不需要为 FIT 增加条目（不调用位置接口）。

## 6. 测试与验证

`pnpm --filter @running/running-of-the-day test` 用 Node 自带类型剥离直接加载 TS，`scripts/fit-fixture.mjs` 在测试里现造 FIT 二进制：

| 用例                  | 覆盖                                                      |
| --------------------- | --------------------------------------------------------- |
| 正常文件              | file_id/record/session/lap/activity、缩放、半圆→度、CRC   |
| 截断文件              | 明确报 `TRUNCATED`，不返回半份数据                        |
| CRC 损坏              | 明确报 `BAD_CRC`                                          |
| 定义异常              | 无 definition 的 data message、字段长度 0                 |
| 字段缺失              | 不崩，缺字段留空并可写提示                                |
| 压缩时间戳            | 5bit 偏移还原，时间戳连续                                 |
| 未知 message / 64-bit | 按 size 跳过，后续 session 正常                           |
| 时区                  | `activity.local_timestamp` → 本地墙钟；无偏移时用设备时区 |
| 大端文件              | 大端定义 + 数据可解析                                     |
| 轨迹抽稀              | 静止点/无效点过滤、直线压成 2 点、15k 点落在一二百点      |

`pnpm --filter @running/running-of-the-day verify:devtools` 通过微信文件选择 API 的测试替身导入 FIT 夹具，并检查运动日期、轨迹落盘、返回编辑及导出 PNG。截图路径见 [#15 验收记录](../release/issue-15-validation.md)。

## 7. 已知限制

- 只支持 FIT；TCX / GPX 仍待评估。
- 微信内使用 [wx.chooseMessageFile](https://developers.weixin.qq.com/miniprogram/dev/api/media/image/wx.chooseMessageFile.html) 选择聊天附件，非系统文件选择器；[wx.miniapp.chooseFile](https://developers.weixin.qq.com/miniprogram/dev/platform-capabilities/miniapp/api/miniapp/chooseFile) 针对独立安装包。
- [supportedMaterials](https://developers.weixin.qq.com/miniprogram/dev/framework/material/support_material.html) 是 Android 微信聊天附件打开入口，并不是系统文件选择器；未对 FIT 启用。
- 爬升读取 FIT 的 session 汇总，单次活动可回退到完整圈汇总；不从高程采样估算。
- 真机未实测：`chooseMessageFile` 的扩展名过滤与大小上限、低端 Android 的解析/绘制性能。开发者工具自动化只覆盖 mock 文件入口。
- 开始时间依次取 session、lap 或首条带时间戳的 record。日期和时间优先采用 FIT 内的时区偏移，缺少偏移时用设备时区在运动时刻的偏移。没有可用时间戳时保留当前表单日期。
