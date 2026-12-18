# 首页功能图标

收藏当前、清除起跑时刻和回到顶部使用 `kubai-icons-static@0.21.1` 的 `svg-line/` 素材，遵循 Hachure 0.8.0 的图形规范。[上游发布包](https://www.npmjs.com/package/kubai-icons-static/v/0.21.1) · [Hachure 图形与图像规范](https://github.com/halil-pan/hachure/blob/main/guidelines/imagery.md)

| 操作 | 上游文件 | 轮廓色 |
| --- | --- | --- |
| 收藏当前 | `bookmark-plus.svg` | `--ink` |
| 清除起跑时刻 | `eraser.svg` | `--muted` |
| 回到顶部 | `arrow-up.svg` | `--card-button-ink` |

小程序使用独立的 SVG 文件。`*-light.svg` 和 `*-dark.svg` 仅将原文件的 `currentColor` 替换为对应主题的控件文字色，保留原版路径、24 × 24 网格和 2 单位线宽。素材与 [MIT 许可](../miniprogram/assets/kubai-line/LICENSE) 一同存放在 `miniprogram/assets/kubai-line/`。
