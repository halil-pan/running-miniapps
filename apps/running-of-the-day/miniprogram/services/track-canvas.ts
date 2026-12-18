import type { TrackShape } from '../models/index';
import { fitTrackToRect } from './track';

type Ctx = WechatMiniprogram.CanvasRenderingContext.CanvasRenderingContext2D;

/** 预览与导出共用同一条轨迹投影、线条和起终点绘制。 */
export function drawTrackPolyline(
  ctx: Ctx,
  track: TrackShape,
  theme: { routeLine: string; text: string },
  rect: { x: number; y: number; width: number; height: number },
  options: { backingWidth?: number } = {},
): void {
  const points = fitTrackToRect(track, rect);
  if (points.length < 2) {
    return;
  }

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 底下一层更宽的轨迹线：加深，避免小尺寸下看不清
  ctx.strokeStyle = theme.routeLine;
  ctx.lineWidth = options.backingWidth ?? 9;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  points.slice(1).forEach((point) => ctx.lineTo(point.x, point.y));
  ctx.stroke();

  ctx.strokeStyle = theme.text;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  points.slice(1).forEach((point) => ctx.lineTo(point.x, point.y));
  ctx.stroke();

  const start = points[0];
  const end = points[points.length - 1];
  ctx.strokeStyle = theme.text;
  ctx.lineWidth = 3;
  ctx.fillStyle = theme.routeLine;
  ctx.beginPath();
  ctx.arc(start.x, start.y, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = theme.text;
  ctx.beginPath();
  ctx.arc(end.x, end.y, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
