import type { PosterMetric } from '../models/index';
import type { CanvasPosterModel } from './poster';
import { drawPosterGearIcon } from './poster-gear-icons';
import { ANTON_GLYPHS } from './poster-glyphs';
import { drawTrackPolyline } from './track-canvas';

export const POSTER_WIDTH = 1080;
export const POSTER_HEIGHT = 1440;

const DEFAULT_PHOTO = '/assets/poster/night-run.jpg';
const WHITE = '#faf3dd';
const YELLOW = '#eaff35';
const INK = '#0c0d09';
const PAD = 56;
const CONTENT = POSTER_WIDTH - PAD * 2;
const METRIC_HEIGHT = 216;
const GEAR_HEIGHT = 200;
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
      ctx.fillText(`${chars.join('')}…`, x, y);
      return;
    }
  }
  ctx.fillText(chars.join(''), x, y);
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
  ctx.translate(x, y);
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

export async function drawPoster(canvas: WechatMiniprogram.Canvas, model: CanvasPosterModel) {
  const chosen = model.photo ? await loadPhoto(canvas, model.photo) : null;
  const photo = chosen ?? (await loadPhoto(canvas, DEFAULT_PHOTO));
  const { metrics, gear, track } = model;
  const bandHeight = (metrics.length ? METRIC_HEIGHT : 0) + (gear.length ? GEAR_HEIGHT : 0);
  const heroHeight = POSTER_HEIGHT - bandHeight;
  canvas.width = POSTER_WIDTH;
  canvas.height = POSTER_HEIGHT;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#101d30';
  ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT);
  if (photo) {
    const scale = Math.max(POSTER_WIDTH / photo.width, heroHeight / photo.height);
    const width = POSTER_WIDTH / scale;
    const height = heroHeight / scale;
    // Preserve the runner on the right when the default background needs a tighter crop.
    const left = (photo.width - width) * (chosen ? 0.5 : 0.8);
    ctx.drawImage(
      photo,
      left,
      (photo.height - height) / 2,
      width,
      height,
      0,
      0,
      POSTER_WIDTH,
      heroHeight,
    );
  }

  if (chosen) {
    const shade = ctx.createLinearGradient(0, 0, 0, heroHeight);
    shade.addColorStop(0, 'rgba(8,17,32,.66)');
    shade.addColorStop(0.19, 'rgba(8,17,32,.24)');
    shade.addColorStop(0.44, 'rgba(8,17,32,0)');
    shade.addColorStop(1, 'rgba(8,17,32,.72)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, POSTER_WIDTH, heroHeight);
  }

  ctx.fillStyle = WHITE;
  text(ctx, 'RUNNING OF THE DAY', 43, 58, 'italic 900 32px', 440);
  ctx.textAlign = 'right';
  text(ctx, model.dateLabel, POSTER_WIDTH - 58, 58, 'italic 900 35px', 320);
  ctx.textAlign = 'left';
  if (track && track.points.length > 1) {
    drawTrackPolyline(
      ctx,
      track,
      { routeLine: '#101d30', text: YELLOW },
      { x: 85, y: 216, width: Math.min(220, 210 * track.aspect), height: 210 },
    );
  }

  const baseline = heroHeight - 29;
  ctx.fillStyle = WHITE;
  const distanceWidth = display(ctx, model.distance, 19, baseline, 330, 664);
  ctx.fillStyle = YELLOW;
  display(
    ctx,
    'KM',
    19 + distanceWidth + (model.distance.length > 4 ? 8 : -33),
    baseline,
    101,
    174,
    1.24,
  );
  const result = { photoError: Boolean(model.photo && !chosen) };
  if (!bandHeight) return result;

  ctx.fillStyle = YELLOW;
  ctx.fillRect(0, heroHeight, POSTER_WIDTH, bandHeight);
  ctx.fillStyle = INK;
  const metricWidth = (CONTENT + 44) / Math.max(1, metrics.length);
  metrics.forEach(({ key, value }, index) => {
    const x = PAD + index * metricWidth;
    const width = Math.min(metricWidth - 20, POSTER_WIDTH - PAD - x);
    text(ctx, METRIC_LABELS[key], x + 10, heroHeight + 64, 'italic 900 44px', width - 10);
    display(ctx, value, x, heroHeight + 186, metrics.length > 2 ? 103 : 120, width, 1.22);
  });

  if (gear.length) {
    const y = heroHeight + (metrics.length ? METRIC_HEIGHT : 0);
    if (metrics.length) ctx.fillRect(PAD, y - 1, CONTENT, 2);
    const columns =
      gear.length === 3
        ? [PAD, 384, 774, POSTER_WIDTH - 30]
        : Array.from(
            { length: gear.length + 1 },
            (_, index) => PAD + (CONTENT * index) / gear.length,
          );
    gear.forEach((item, index) => {
      const x = columns[index];
      const width = columns[index + 1] - x - (index === gear.length - 1 ? 0 : 20);
      drawPosterGearIcon(ctx, item.category, x, y + 22, 34, INK);
      fittedText(ctx, item.brand, x, y + 99, 44, 29, width);
      fittedText(ctx, item.name, x, y + 140, 35, 25, width);
    });
  }
  return result;
}
