import type { DayEntry, GearItem, PosterMetric } from '../models/index';
import {
  calculatePace,
  FEELING_LABELS,
  formatDistance,
  formatDurationClock,
  formatPace,
} from '../utils/format';
import { formatDateSlash } from '../utils/date';
import { getPosterGearIds } from './storage';

export function buildPosterData(entry: DayEntry, library: GearItem[]) {
  const { run } = entry;
  if (!run) {
    return null;
  }
  const selectedMetrics = entry.posterMetrics ?? ['time', 'pace'];
  const values: Record<PosterMetric, string> = {
    time: formatDurationClock(run.durationSec),
    pace: formatPace(calculatePace(run.distanceKm, run.durationSec)),
    feeling: run.feeling ? FEELING_LABELS[run.feeling] : '',
    temperature: Number.isFinite(run.temperatureC) ? `${run.temperatureC} °C` : '',
  };
  const labels: Record<PosterMetric, string> = {
    time: '时间',
    pace: '配速 / KM',
    feeling: '体感',
    temperature: '气温',
  };
  const options = (Object.keys(labels) as PosterMetric[]).map((key) => ({
    key,
    label: labels[key],
    value: values[key],
    selected: selectedMetrics.includes(key),
  }));
  const gear = getPosterGearIds(entry)
    .map((id) => library.find((item) => item.id === id))
    .filter((item): item is GearItem => Boolean(item));
  return {
    dateLabel: `${formatDateSlash(run.date)} / ${run.date.slice(0, 4)}`,
    distance: formatDistance(run.distanceKm),
    options,
    metrics: options.filter(({ selected, value }) => selected && value),
    gear,
    photo: entry.photo?.path,
    track: run.track,
  };
}

export type CanvasPosterModel = NonNullable<ReturnType<typeof buildPosterData>>;
