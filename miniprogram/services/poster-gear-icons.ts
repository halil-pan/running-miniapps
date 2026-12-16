import type { GearCategory } from '../models/index';

type Ctx = WechatMiniprogram.CanvasRenderingContext.CanvasRenderingContext2D;
type Point = readonly [x: number, y: number];

// Icons are drawn on a 24 × 24 grid. A null entry lifts the pen.
const OUTLINES: Record<GearCategory, readonly (Point | null)[]> = {
  shoes: [
    [3, 15],
    [4, 8],
    [7, 8],
    [9, 12],
    [13, 10],
    [15, 13],
    [18, 15],
    [21, 15],
    [22, 17],
    [22, 20],
    [2, 20],
    [2, 17],
    [3, 15],
    null,
    [3, 17],
    [22, 17],
    null,
    [12, 12],
    [11, 14],
    null,
    [15, 13],
    [14, 15],
  ],
  top: [
    [5, 3],
    [9, 3],
    [9, 5],
    [10, 7],
    [14, 7],
    [15, 5],
    [15, 3],
    [19, 3],
    [19, 8],
    [20, 10],
    [21, 11],
    [20, 21],
    [4, 21],
    [3, 11],
    [4, 10],
    [5, 8],
    [5, 3],
  ],
  bottom: [
    [4, 4],
    [20, 4],
    [22, 19],
    [14, 21],
    [12, 13],
    [10, 21],
    [2, 19],
    [4, 4],
    null,
    [4, 7],
    [20, 7],
  ],
  watch: [
    [9, 6],
    [10, 2],
    [14, 2],
    [15, 6],
    null,
    [9, 18],
    [10, 22],
    [14, 22],
    [15, 18],
    null,
    [9, 6],
    [15, 6],
    [18, 9],
    [18, 15],
    [15, 18],
    [9, 18],
    [6, 15],
    [6, 9],
    [9, 6],
    null,
    [12, 9],
    [12, 12],
    [14, 13],
    null,
    [18, 12],
    [20, 12],
  ],
  hat: [
    [3, 15],
    [3, 12],
    [5, 8],
    [8, 6],
    [12, 6],
    [16, 8],
    [18, 12],
    [18, 15],
    [22, 16],
    [22, 18],
    [2, 18],
    [2, 15],
    [18, 15],
    null,
    [10, 6],
    [12, 9],
    [13, 15],
  ],
  glasses: [
    [2, 9],
    [9, 9],
    [10, 11],
    [9, 15],
    [7, 16],
    [4, 16],
    [2, 14],
    [2, 9],
    null,
    [14, 11],
    [15, 9],
    [22, 9],
    [22, 14],
    [20, 16],
    [17, 16],
    [15, 15],
    [14, 11],
    null,
    [10, 11],
    [14, 11],
  ],
  socks: [
    [7, 3],
    [15, 3],
    [15, 12],
    [18, 15],
    [21, 16],
    [22, 18],
    [21, 20],
    [19, 21],
    [15, 21],
    [8, 18],
    [6, 16],
    [6, 13],
    [7, 3],
    null,
    [7, 6],
    [15, 6],
  ],
  other: [
    [3, 7],
    [12, 3],
    [21, 7],
    [21, 17],
    [12, 21],
    [3, 17],
    [3, 7],
    [12, 11],
    [21, 7],
    null,
    [12, 11],
    [12, 21],
  ],
};

export function drawPosterGearIcon(
  ctx: Ctx,
  category: GearCategory,
  x: number,
  y: number,
  size: number,
  color: string,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = color;
  ctx.beginPath();

  let newStroke = true;
  for (const point of OUTLINES[category]) {
    if (!point) {
      newStroke = true;
      continue;
    }
    const [px, py] = point;
    if (newStroke) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
    newStroke = false;
  }
  ctx.stroke();
  ctx.restore();
}
