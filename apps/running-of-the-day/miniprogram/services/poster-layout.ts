import {
  PHOTO_FILTERS,
  POSTER_HEIGHTS,
  type FilterStrengths,
  type PosterRatio,
} from '../models/index';
import type { PosterBrandMode, PosterCorner, PosterLayout } from '../models/index';

export const POSTER_CORNERS: { value: PosterCorner; label: string }[] = [
  { value: 'top-left', label: '左上' },
  { value: 'top-right', label: '右上' },
  { value: 'bottom-left', label: '左下' },
  { value: 'bottom-right', label: '右下' },
];

export const POSTER_BRAND_MODES: { value: PosterBrandMode; label: string }[] = [
  { value: 'logo', label: '品牌标识' },
  { value: 'name', label: '品牌名称' },
  { value: 'hidden', label: '隐藏品牌' },
];

const DEFAULT_LAYOUT: PosterLayout = {
  runCorner: 'top-left',
  gearCorner: 'bottom-left',
  showGearIcon: true,
  brandMode: 'logo',
  showGearName: true,
  // 未配置时默认显示；已有记录明确保存的关闭选择不会被覆盖。
  showAttribution: true,
};

export function isPosterCorner(value: unknown): value is PosterCorner {
  return POSTER_CORNERS.some((corner) => corner.value === value);
}

export function isPosterBrandMode(value: unknown): value is PosterBrandMode {
  return POSTER_BRAND_MODES.some((mode) => mode.value === value);
}

export const POSTER_RATIOS = Object.keys(POSTER_HEIGHTS) as PosterRatio[];
export function filterStrength(layout: PosterLayout) {
  const filter = layout.photoFilter;
  if (!filter || filter === 'original') return 0;
  if (filter === 'film') return 50;
  return (
    layout.strengths?.[filter] ?? (filter === 'trail' ? layout.trailStrength : undefined) ?? 50
  );
}
export function normalizePosterLayout(layout?: Partial<PosterLayout>): PosterLayout {
  const strengths: FilterStrengths = {};
  for (const key of PHOTO_FILTERS) {
    if (key === 'original' || key === 'film') continue;
    const v = layout?.strengths?.[key];
    if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 100) strengths[key] = v;
  }
  const runCorner = isPosterCorner(layout?.runCorner) ? layout.runCorner : DEFAULT_LAYOUT.runCorner;
  const gearCorner = isPosterCorner(layout?.gearCorner)
    ? layout.gearCorner
    : DEFAULT_LAYOUT.gearCorner;
  return {
    ...(layout?.ratio && POSTER_RATIOS.includes(layout.ratio) ? { ratio: layout.ratio } : {}),
    ...(Object.keys(strengths).length ? { strengths } : {}),
    ...(layout?.photoFilter && PHOTO_FILTERS.includes(layout.photoFilter)
      ? { photoFilter: layout.photoFilter }
      : {}),
    ...(typeof layout?.trailStrength === 'number' &&
    Number.isInteger(layout.trailStrength) &&
    layout.trailStrength >= 0 &&
    layout.trailStrength <= 100
      ? { trailStrength: layout.trailStrength }
      : {}),
    runCorner,
    gearCorner:
      runCorner !== gearCorner
        ? gearCorner
        : runCorner === DEFAULT_LAYOUT.gearCorner
          ? DEFAULT_LAYOUT.runCorner
          : DEFAULT_LAYOUT.gearCorner,
    showGearIcon:
      typeof layout?.showGearIcon === 'boolean' ? layout.showGearIcon : DEFAULT_LAYOUT.showGearIcon,
    brandMode: isPosterBrandMode(layout?.brandMode) ? layout.brandMode : DEFAULT_LAYOUT.brandMode,
    showGearName:
      typeof layout?.showGearName === 'boolean' ? layout.showGearName : DEFAULT_LAYOUT.showGearName,
    showAttribution:
      typeof layout?.showAttribution === 'boolean'
        ? layout.showAttribution
        : DEFAULT_LAYOUT.showAttribution,
  };
}

export function movePosterBlock(
  layout: PosterLayout,
  block: 'runCorner' | 'gearCorner',
  corner: PosterCorner,
): PosterLayout {
  const other = block === 'runCorner' ? 'gearCorner' : 'runCorner';
  return {
    ...layout,
    [block]: corner,
    [other]: corner === layout[other] ? layout[block] : layout[other],
  };
}

export function hasGearContent(layout: PosterLayout): boolean {
  return layout.showGearIcon || layout.showGearName || layout.brandMode !== 'hidden';
}
