import type { DayEntry, GearItem, PosterMetric } from '../models/index';
import {
  calculatePace,
  FEELING_LABELS,
  formatDistance,
  formatDurationClock,
  formatPace,
} from '../utils/format';
import { formatDateSlash } from '../utils/date';
import { getPosterGearIds, MAX_POSTER_GEAR } from './storage';
import { hasGearContent, normalizePosterLayout } from './poster-layout';

function formatFitMetric(value: number | undefined, min: number): string {
  return typeof value === 'number' && Number.isFinite(value) && value >= min
    ? String(Math.round(value))
    : '';
}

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
    heartRate: formatFitMetric(run.metrics?.avgHeartRate, 1),
    ascent: formatFitMetric(run.metrics?.totalAscentMeters, 0),
  };
  const labels: Record<PosterMetric, string> = {
    time: '时间',
    pace: '配速 / KM',
    feeling: '体感',
    temperature: '气温',
    heartRate: '平均心率',
    ascent: '累计爬升',
  };
  const options = (Object.keys(labels) as PosterMetric[]).map((key) => ({
    key,
    label: labels[key],
    value: values[key],
    selected: selectedMetrics.includes(key),
    missingLabel: key === 'heartRate' || key === 'ascent' ? '无数据' : '未填写',
  }));
  const gear = getPosterGearIds(entry)
    .map((id) => library.find((item) => item.id === id))
    .filter((item): item is GearItem => Boolean(item));
  const layout = normalizePosterLayout(entry.posterLayout);
  if (!entry.photo?.path && layout.photoFilter === 'film') layout.photoFilter = 'original';
  return {
    dateLabel: `${formatDateSlash(run.date)} / ${run.date.slice(0, 4)}`,
    distance: formatDistance(run.distanceKm),
    options,
    missingManualMetrics: !values.feeling || !values.temperature,
    metrics: options.filter(({ selected, value }) => selected && value),
    gear,
    maxGear: MAX_POSTER_GEAR,
    layout,
    showGear: !entry.hidePosterGear && hasGearContent(layout),
    photo: entry.photo?.path,
    track: run.track,
  };
}

export type CanvasPosterModel = NonNullable<ReturnType<typeof buildPosterData>>;
