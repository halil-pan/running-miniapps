# 配图槽位与本地存储策略

- 状态：已实现（[#5](https://github.com/halil-pan/running-of-the-day/issues/5)）
- 关联：[design-spec](../prototype/design-spec.md) · [privacy-guide](../release/privacy-guide.md) · [privacy-authorize](../release/privacy-authorize.md)
- 代码：`pages/poster/`、`services/photo-store.ts`、`services/poster-canvas.ts`

## 1. 范围

照片铺满分享卡信息带上方。用相册或相机选图后进入 1:1 裁剪，Canvas 再按数据与装备的实际占高居中裁切。未选照片时显示内置夜跑照片。

## 2. 交互

- 「从相册选择」「拍照」调用 `wx.chooseMedia`，随后用 `wx.cropImage` 裁剪。已选照片可替换或移除。
- 取消选图或裁剪时保留原图。裁剪接口不可用或裁剪失败时使用原图，由 Canvas 等比铺满。
- 读取权限被拒时可打开设置。隐私授权被拒时可查看隐私保护指引。

## 3. 存储：跟随当天记录，按天保留

**决策：配图跟随「当天记录」保留，不是用完即清。** 放在本地用户目录，只在 Storage 里存路径与元信息：

```ts
interface PhotoMeta {
  path: string; // wx.env.USER_DATA_PATH/photos/<date>-<ts>.<ext>
  width: number;
  height: number;
  bytes: number;
  addedAt: string;
}
```

- 图片二进制不进 Storage（Storage 只有 10MB 上限，且会把整张图序列化进同步读写）。
- 记录字段是 `DayEntry.photo`，与 `run` / `gearIds` / `template` 同级；换图时删旧文件，移除时删文件 + 清字段。
- 目录：`wx.env.USER_DATA_PATH/photos/`，文件名带日期与时间戳，便于人工排查。

### 3.1 容量兜底（超出按最旧清理）

`services/photo-store.ts` 的 `PHOTO_POLICY`：

| 项         | 值    | 说明                                           |
| ---------- | ----- | ---------------------------------------------- |
| `maxDays`  | 14 天 | 最多保留最近 14 天有配图的记录                 |
| `maxBytes` | 24 MB | 所有配图文件总量上限，压缩后的手机照片约 30 张 |

清理规则（`prunePhotos()`，每次成功写入新配图后触发）：

1. 按日期倒序遍历所有 `rotd:v1:day:*` 记录（新的先保留）；
2. 同时满足「天数 < 14」且「累计字节 ≤ 24MB」的记录保留；
3. 超出的记录：先 `unlink` 本地文件，再从当天记录里删掉 `photo` 字段（其它数据不动）；
4. 只清理配图，不清理跑步数据、装备与模板。

这样「当天记录留着、老配图逐步淘汰」：14 天以内重新打开某天海报仍然有图，更早的记录只是少一张配图。

## 4. 导出

`drawPoster()` 在绘制前加载照片，以等比缩放和居中裁切铺满上方区域。亮图叠加渐变保证文字可读，轨迹使用深色描边。用户配图读取失败时使用默认夜跑照片并显示可操作的错误提示。

预览直接显示 1080 × 1440 PNG。保存图片和分享菜单接收同一文件路径。

## 5. 验证

开发者工具验证选图、裁剪接口接入、移除、预览与导出。真机相册、相机权限和系统裁剪界面待验收。见 [#15 验收记录](../release/issue-15-validation.md)。

## 6. 隐私

- 相册（读取）与摄像头必须在公众平台《隐私保护指引》里声明，文案见 [privacy-guide](../release/privacy-guide.md) 2.2 / 2.3。
- 只读用户主动选择的那一张照片，不做批量扫描、不上传服务器。
- 海报不标注数据来源（沿用 ADR 0002）。
