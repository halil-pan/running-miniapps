import type { TrackShape } from '../models/index';
import { fitTrackToRect } from '../services/track';

const WIDTH = 300;
const HEIGHT = 150;

export function trackVisualGeometry(shape: TrackShape | null | undefined) {
  if (!shape?.points || shape.points.length < 2) return null;
  const cleanPoints = shape.points.filter(
    ({ x, y }) => Number.isFinite(x) && x >= 0 && x <= 1 && Number.isFinite(y) && y >= 0 && y <= 1,
  );
  if (cleanPoints.length < 2) return null;
  const points = fitTrackToRect(
    { ...shape, points: cleanPoints },
    {
      x: 7,
      y: 7,
      width: WIDTH - 14,
      height: HEIGHT - 14,
    },
  );
  const start = points[0];
  const end = points[points.length - 1];
  const position = ({ x, y }: { x: number; y: number }) => ({
    left: (x * 100) / WIDTH,
    top: (y * 100) / HEIGHT,
  });
  return {
    start: position(start),
    end: position(end),
    segments: points.slice(1).map((point, id) => {
      const prev = points[id];
      const dx = point.x - prev.x;
      const dy = point.y - prev.y;
      return {
        id,
        ...position(prev),
        width: (Math.hypot(dx, dy) * 100) / WIDTH,
        angle: (Math.atan2(dy, dx) * 180) / Math.PI,
      };
    }),
  };
}
