import { GEAR_CATEGORY_LABELS } from './gear-schema';
import type { CanvasPosterModel } from './poster';
import { drawTrackPolyline } from './track-canvas';

export const POSTER_WIDTH = 1080;
export const POSTER_HEIGHT = 1440;

const NAVY = '#0d192b';
const WHITE = '#fff9ed';
const YELLOW = '#eaff43';
const PAD = 60;
const CONTENT = POSTER_WIDTH - PAD * 2;
const FONT = '"PingFang SC", "Helvetica Neue", Arial, sans-serif';

type Ctx = WechatMiniprogram.CanvasRenderingContext.CanvasRenderingContext2D;

function text(ctx: Ctx, value: string, x: number, y: number, font: string, maxWidth: number) {
  ctx.font = `${font} ${FONT}`;
  ctx.fillText(value, x, y, maxWidth);
}

function fitText(ctx: Ctx, value: string, maxWidth: number): string {
  if (ctx.measureText(value).width <= maxWidth) return value;
  const chars = Array.from(value);
  while (chars.length && ctx.measureText(`${chars.join('')}…`).width > maxWidth) chars.pop();
  return `${chars.join('')}…`;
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
  const photo = model.photo ? await loadPhoto(canvas, model.photo) : null;
  const { metrics, gear, track } = model;
  const bandHeight = (metrics.length ? 176 : 0) + (gear.length ? 112 : 0);
  const heroHeight = POSTER_HEIGHT - bandHeight;
  canvas.width = POSTER_WIDTH;
  canvas.height = POSTER_HEIGHT;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT);
  if (photo) {
    const scale = Math.max(POSTER_WIDTH / photo.width, heroHeight / photo.height);
    const width = POSTER_WIDTH / scale;
    const height = heroHeight / scale;
    ctx.drawImage(
      photo,
      (photo.width - width) / 2,
      (photo.height - height) / 2,
      width,
      height,
      0,
      0,
      POSTER_WIDTH,
      heroHeight,
    );
  }

  const shade = ctx.createLinearGradient(0, 0, 0, heroHeight);
  shade.addColorStop(0, photo ? 'rgba(8,17,32,.83)' : '#1d314d');
  shade.addColorStop(0.35, photo ? 'rgba(8,17,32,.16)' : '#14233a');
  shade.addColorStop(1, photo ? 'rgba(8,17,32,.94)' : NAVY);
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, POSTER_WIDTH, heroHeight);

  ctx.fillStyle = WHITE;
  text(ctx, 'RUNNING OF THE DAY', PAD, 100, '800 37px', 560);
  ctx.textAlign = 'right';
  text(ctx, model.dateLabel, POSTER_WIDTH - PAD, 100, '600 34px', 285);
  ctx.textAlign = 'left';
  if (track && track.points.length > 1) {
    drawTrackPolyline(
      ctx,
      track,
      { routeLine: NAVY, text: YELLOW },
      { x: PAD + 10, y: heroHeight - 599, width: 310, height: 242 },
    );
  }

  ctx.fillStyle = WHITE;
  text(ctx, model.distance, PAD, heroHeight - 99, 'italic 900 258px', CONTENT - 102);
  const distanceWidth = Math.min(ctx.measureText(model.distance).width, CONTENT - 102);
  ctx.fillStyle = YELLOW;
  text(ctx, 'KM', PAD + distanceWidth + 17, heroHeight - 102, 'italic 800 49px', 85);
  if (!bandHeight) return { photoError: Boolean(model.photo && !photo) };

  ctx.fillStyle = YELLOW;
  ctx.fillRect(0, heroHeight, POSTER_WIDTH, bandHeight);
  ctx.fillStyle = NAVY;
  const metricWidth = CONTENT / metrics.length;
  metrics.forEach(({ label, value }, index) => {
    const x = PAD + index * metricWidth;
    text(ctx, label, x, heroHeight + 60, '700 30px', metricWidth - 22);
    text(ctx, value, x, heroHeight + 126, 'italic 800 59px', metricWidth - 22);
  });

  if (gear.length) {
    const y = heroHeight + (metrics.length ? 176 : 0);
    if (metrics.length) ctx.fillRect(PAD, y - 3, CONTENT, 2);
    const column = CONTENT / gear.length;
    gear.forEach((item, index) => {
      const x = PAD + index * column;
      text(
        ctx,
        `${GEAR_CATEGORY_LABELS[item.category]} · ${item.brand}`,
        x,
        y + 43,
        '600 24px',
        column - 22,
      );
      ctx.font = `700 32px ${FONT}`;
      text(ctx, fitText(ctx, item.name, column - 22), x, y + 83, '700 32px', column - 22);
    });
  }
  return { photoError: Boolean(model.photo && !photo) };
}
