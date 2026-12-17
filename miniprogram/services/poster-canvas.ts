import type { PosterCorner, PosterMetric } from '../models/index';
import type { CanvasPosterModel } from './poster';
import { preloadGearLogos } from './brand-logo';
import { drawPosterGearIcon } from './poster-gear-icons';
import { ANTON_GLYPHS } from './poster-glyphs';
import { drawTrackPolyline } from './track-canvas';

export const POSTER_WIDTH = 1080;
export const POSTER_HEIGHT = 1440;

const DEFAULT_PHOTO = '/assets/poster/night-run.jpg';
const WHITE = '#faf3dd';
const YELLOW = '#eaff35';
const PAD = 56;
const CONTENT = POSTER_WIDTH - PAD * 2;
const METRIC_HEIGHT = 126;
const BLOCK_WIDTH = 448;
const GEAR_ROW_HEIGHT = 43;
const FONT = 'Arial, "PingFang SC", sans-serif';

const METRIC_LABELS: Record<PosterMetric, string> = {
  time: 'TIME',
  pace: 'PACE / KM',
  feeling: 'FEEL',
  temperature: 'TEMP',
};
type Ctx = WechatMiniprogram.CanvasRenderingContext.CanvasRenderingContext2D;

function text(ctx: Ctx, value: string, x: number, y: number, font: string, maxWidth: number) {
  ctx.font = `${font} ${FONT}`;
  ctx.fillText(value, x, y, maxWidth);
}

function fittedText(
  ctx: Ctx,
  value: string,
  x: number,
  y: number,
  size: number,
  minimum: number,
  maxWidth: number,
) {
  ctx.font = `700 ${size}px ${FONT}`;
  const fitted = Math.max(
    minimum,
    Math.min(size, Math.floor((size * maxWidth) / ctx.measureText(value).width)),
  );
  ctx.font = `700 ${fitted}px ${FONT}`;
  const chars = Array.from(value);
  while (chars.length && ctx.measureText(chars.join('')).width > maxWidth) {
    chars.pop();
    if (ctx.measureText(`${chars.join('')}…`).width <= maxWidth) {
      const truncated = `${chars.join('')}…`;
      ctx.fillText(truncated, x, y);
      return ctx.measureText(truncated).width;
    }
  }
  const label = chars.join('');
  ctx.fillText(label, x, y);
  return ctx.measureText(label).width;
}

/** Draw bundled font outlines so the numeric typography is identical on each platform. */
function display(
  ctx: Ctx,
  value: string,
  x: number,
  y: number,
  size: number,
  maxWidth: number,
  stretch = 1,
) {
  const glyphs = Array.from(value, (char) => ANTON_GLYPHS[char as keyof typeof ANTON_GLYPHS]);
  if (glyphs.some((glyph) => !glyph)) {
    text(ctx, value, x, y, `italic 900 ${Math.round(size * 0.78)}px`, maxWidth);
    return maxWidth;
  }
  const heightScale = size / 1000;
  const advance = glyphs.reduce((sum, [width]) => sum + width, 0);
  const widthScale = Math.min(heightScale * stretch, maxWidth / (advance + 220));

  ctx.save();
  ctx.translate(ctx.textAlign === 'right' ? x - advance * widthScale : x, y);
  ctx.transform(widthScale, 0, -widthScale * 0.28, heightScale, 0, 0);
  for (const [width, commands] of glyphs) {
    ctx.beginPath();
    for (const command of commands) {
      switch (command[0]) {
        case 'M':
          ctx.moveTo(command[1], command[2]);
          break;
        case 'L':
          ctx.lineTo(command[1], command[2]);
          break;
        case 'Q':
          ctx.quadraticCurveTo(command[1], command[2], command[3], command[4]);
          break;
      }
    }
    ctx.fill();
    ctx.translate(width, 0);
  }
  ctx.restore();
  return advance * widthScale;
}

function loadPhoto(canvas: WechatMiniprogram.Canvas, path: string) {
  return new Promise<WechatMiniprogram.Image | null>((resolve) => {
    const image = canvas.createImage();
    image.onload = () => resolve(image.width && image.height ? image : null);
    image.onerror = () => resolve(null);
    image.src = path;
  });
}

function cornerAnchor(corner: PosterCorner, height: number, bottom: number) {
  const right = corner.endsWith('right');
  return {
    right,
    x: right ? POSTER_WIDTH - PAD : PAD,
    y: corner.startsWith('bottom') ? bottom - height : 145,
  };
}

export async function drawPoster(canvas: WechatMiniprogram.Canvas, model: CanvasPosterModel) {
  const chosen = model.photo ? await loadPhoto(canvas, model.photo) : null;
  const photo = chosen ?? (await loadPhoto(canvas, DEFAULT_PHOTO));
  const { metrics, gear, track, layout } = model;
  const showGear = model.showGear && gear.length > 0;
  const logos =
    showGear && layout.brandMode === 'logo' ? await preloadGearLogos(gear, WHITE) : null;
  canvas.width = POSTER_WIDTH;
  canvas.height = POSTER_HEIGHT;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#101d30';
  ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT);
  if (photo) {
    const scale = Math.max(POSTER_WIDTH / photo.width, POSTER_HEIGHT / photo.height);
    const width = POSTER_WIDTH / scale;
    const height = POSTER_HEIGHT / scale;
    ctx.drawImage(
      photo,
      (photo.width - width) * (chosen ? 0.5 : 1),
      (photo.height - height) / 2,
      width,
      height,
      0,
      0,
      POSTER_WIDTH,
      POSTER_HEIGHT,
    );
  }

  const shade = ctx.createLinearGradient(0, 0, 0, POSTER_HEIGHT);
  shade.addColorStop(0, 'rgba(5,12,20,.28)');
  shade.addColorStop(0.47, 'rgba(5,12,20,.10)');
  shade.addColorStop(1, 'rgba(5,12,20,.37)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT);

  const bottom = POSTER_HEIGHT - (metrics.length ? METRIC_HEIGHT + 43 : PAD);
  const hasTrack = Boolean(track && track.points.length > 1);
  const run = cornerAnchor(layout.runCorner, hasTrack ? 310 : 130, bottom);
  const kit = cornerAnchor(layout.gearCorner, gear.length * GEAR_ROW_HEIGHT, bottom);

  ctx.shadowColor = 'rgba(2,7,12,.87)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 1;
  ctx.fillStyle = WHITE;
  text(ctx, 'RUNNING OF THE DAY', PAD, 70, '800 26px', 444);
  ctx.textAlign = 'right';
  text(ctx, model.dateLabel, POSTER_WIDTH - PAD, 70, '700 24px', 320);
  ctx.textAlign = 'left';

  ctx.fillStyle = YELLOW;
  const baseline = run.y + 120;
  ctx.textAlign = run.right ? 'right' : 'left';
  if (run.right) {
    text(ctx, 'KM', run.x, baseline - 3, '800 28px', 60);
    const unitWidth = ctx.measureText('KM').width;
    display(ctx, model.distance, run.x - unitWidth - 33, baseline, 150, BLOCK_WIDTH - 94);
  } else {
    const distanceWidth = display(ctx, model.distance, run.x, baseline, 150, BLOCK_WIDTH - 94);
    text(ctx, 'KM', run.x + distanceWidth + 21, baseline - 3, '800 28px', 60);
  }
  if (hasTrack && track) {
    const aspect = Number.isFinite(track.aspect) && track.aspect > 0 ? track.aspect : 1;
    const width = Math.min(286, 156 * aspect);
    const height = Math.min(156, width / aspect);
    drawTrackPolyline(
      ctx,
      track,
      { routeLine: '#101d30', text: YELLOW },
      { x: run.right ? run.x - width - 6 : run.x + 6, y: run.y + 142, width, height },
    );
  }

  if (showGear) {
    ctx.textAlign = kit.right ? 'right' : 'left';
    const direction = kit.right ? -1 : 1;
    gear.forEach((item, index) => {
      const center = kit.y + (index + 0.5) * GEAR_ROW_HEIGHT;
      const logo = logos?.get(item);
      const scale = logo
        ? Math.min((layout.showGearName ? 68 : 96) / logo.width, 32 / logo.height)
        : 0;
      const logoWidth = logo ? logo.width * scale : 0;
      const logoHeight = logo ? logo.height * scale : 0;
      const showBrand = layout.brandMode !== 'hidden';
      const iconSpace = layout.showGearIcon ? 39 : 0;
      const brandLimit = layout.showGearName ? 132 : BLOCK_WIDTH - iconSpace;
      const brandSpace = showBrand ? (logo ? logoWidth : brandLimit) + 14 : 0;
      const nameLimit = BLOCK_WIDTH - iconSpace - brandSpace;
      let x = kit.x;
      ctx.fillStyle = WHITE;
      const drawIcon = () => {
        if (!layout.showGearIcon) return;
        drawPosterGearIcon(ctx, item.category, kit.right ? x - 28 : x, center - 14, 28, WHITE);
        x += direction * iconSpace;
      };
      const drawBrand = () => {
        if (!showBrand) return;
        if (logo) {
          ctx.drawImage(
            logo.image,
            logo.x,
            logo.y,
            logo.width,
            logo.height,
            kit.right ? x - logoWidth : x,
            center - logoHeight / 2,
            logoWidth,
            logoHeight,
          );
          x += direction * (logoWidth + 14);
        } else {
          const width = fittedText(ctx, item.brand, x, center + 8, 24, 18, brandLimit);
          x += direction * (width + 14);
        }
      };
      const drawName = () => {
        if (!layout.showGearName) return;
        const width = fittedText(ctx, item.name, x, center + 8, 26, 20, nameLimit);
        x += direction * (width + 14);
      };
      if (kit.right) {
        drawName();
        drawBrand();
        drawIcon();
      } else {
        drawIcon();
        drawBrand();
        drawName();
      }
    });
  }

  ctx.textAlign = 'left';

  if (metrics.length) {
    const y = POSTER_HEIGHT - METRIC_HEIGHT;
    ctx.save();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = 'rgba(250,243,221,.55)';
    ctx.fillRect(PAD, y, CONTENT, 1);
    ctx.restore();
    const width = CONTENT / metrics.length;
    metrics.forEach(({ key, value }, index) => {
      const x = PAD + index * width;
      ctx.fillStyle = '#c5d0d4';
      text(ctx, METRIC_LABELS[key], x, y + 31, '700 18px', width - 14);
      ctx.fillStyle = WHITE;
      display(ctx, value, x, y + 98, 51, width - 19);
    });
  }
  return { photoError: Boolean(model.photo && !chosen) };
}
