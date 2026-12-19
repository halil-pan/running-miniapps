# 图标

品牌母版和设计说明见 [docs/branding](../../docs/branding/README.md)。本目录保存对应的分发图标，修改母版后同步更新。

| 文件 | 用途 |
| --- | --- |
| `logo.svg` | 品牌矢量母版的副本 |
| `icon-1024.png` | 方形品牌图 |
| `icon-512.png` | 一般展示 |
| `icon-144.png` | 微信小程序头像上传尺寸 |
| `icon-rounded-512.png` | README 圆角预览 |

## 同步

在本目录运行：

```sh
cp ../../docs/branding/app-icon.svg logo.svg
cp ../../docs/branding/app-icon-1024.png icon-1024.png
rsvg-convert -w 144 -h 144 logo.svg -o icon-144.png
rsvg-convert -w 512 -h 512 logo.svg -o icon-512.png
magick -size 512x512 xc:black -fill white -draw 'roundrectangle 0,0,511,511,112,112' /tmp/mask.png
magick icon-512.png /tmp/mask.png -alpha off -compose CopyOpacity -composite icon-rounded-512.png
```

微信后台上传方形 `icon-144.png`，圆角由平台裁切。
